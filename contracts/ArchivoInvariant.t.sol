// SPDX-License-Identifier: MIT
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";
import {IERC20Errors, IERC721Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {Hashes} from "@openzeppelin/contracts/utils/cryptography/Hashes.sol";
import {Mercado} from "./Mercado.sol";
import {Prenda} from "./Prenda.sol";
import {Venta} from "./Venta.sol";
import {OpenMarketMock} from "./mocks/OpenMarketMock.sol";
import {TestUSDT0} from "./mocks/TestUSDT0.sol";

/**
 * @notice Random sequences over the three contracts together: drops are created and closed, garments that were not
 * sold go into new drops, garments are bought in the early window and after it, NFTs are offered, bought and
 * re-offered on the market, buyers bid for designs and holders take those bids, NFTs also change hands through a
 * second market, approvals are given and taken back, garments are claimed, and in between the clock moves, sales
 * are paused and the treasury and the account of the brand change.
 *
 * Before every operation the handler works out, from its own books, whether the operation should succeed. A result
 * that does not match is written down as a violation. The books also follow every unit of money: what each wallet
 * must hold and what each treasury and each account of the brand must have received. The books never read the contracts to decide: approvals,
 * approvals taken back, the pause, the treasury in force and every date are kept on the side and compared with the
 * contracts afterwards.
 */
contract ArchivoHandler is Test {
    uint48 public constant DELAY = 1 hours;
    uint48 public constant EARLY_WINDOW = 6 hours;
    uint80 public constant MIN_PRICE = 10 * 10 ** 6;
    uint80 public constant MAX_PRICE = 500 * 10 ** 6;
    uint80 public constant MAX_STORAGE = 100 * 10 ** 6;
    uint48 public constant MAX_LISTING = 30 days;
    uint48 public constant MAX_BID = 30 days;

    struct DropBook {
        uint48 earlyStart;
        uint48 publicStart;
        bool hasEarlyWindow;
        bool closed;
        uint32 freePeriod;
        uint80 feePerPeriod;
        uint80 maxFee;
        uint256 firstId;
        uint256 size;
    }

    struct ItemBook {
        uint32 dropId;
        uint80 price;
        bool sold;
        bool burned;
        address holder;
        uint32 moves;
        uint48 freeUntil;
        /// The account approved for this one NFT: the market, the other market or nobody.
        address approved;
    }

    struct ListingBook {
        bool exists;
        address seller;
        uint80 price;
        uint48 expiresAt;
        uint32 moves;
        uint64 revokedForAll;
        uint64 revokedForNft;
    }

    struct BidBook {
        bool exists;
        uint80 price;
        uint48 expiresAt;
        uint80 maxStorageFee;
        uint256 firstTokenId;
        uint256 lastTokenId;
    }

    /// @dev Why an offer cannot be taken, by the books. The first reason that applies, in this order.
    enum Refusal {
        None,
        Offer,
        Hands,
        NotApproved,
        ForAllTakenBack,
        NftTakenBack
    }

    Prenda public immutable prenda;
    Venta public immutable venta;
    Mercado public immutable mercado;
    /// @dev A second authorized market, through which NFTs change hands behind the back of the first.
    OpenMarketMock public immutable otherMarket;
    TestUSDT0 public immutable usdt;
    address public immutable admin;
    address public immutable operator;

    /// @dev Five wallets. The first four are in the snapshot of every early window; the fifth is not.
    address[] public actors;
    address[2] public treasuries;
    /// @dev The two accounts that take turns receiving the share of the brand.
    address[2] public brands;
    bytes32 public immutable snapshotRoot;

    uint32 public dropCount;
    uint256 public itemCount;
    uint256 public liveCount;
    mapping(uint32 dropId => DropBook) internal _drops;
    mapping(uint256 tokenId => ItemBook) internal _items;
    mapping(uint256 tokenId => ListingBook) internal _listings;
    mapping(bytes32 design => mapping(address bidder => BidBook)) internal _bids;
    mapping(uint32 dropId => mapping(address account => bool)) internal _boughtEarly;

    /// @dev Whether each wallet approves the market for all its NFTs, how many times it took that approval back,
    /// and how many times the approval of each NFT was taken back from the market.
    mapping(address account => bool) public approvesMarket;
    mapping(address account => uint64) public revokedForAllBook;
    mapping(uint256 tokenId => uint64) public revokedForNftBook;
    bool public pausedBook;
    /// @dev The treasury in force.
    address public treasuryBook;
    /// @dev The account that receives the share of the brand.
    address public brandBook;
    /// @dev The account proposed to receive the share of the brand while it has not accepted; nobody otherwise.
    address public pendingBrandBook;

    /// @dev The last drop, the last drop that was closed, garments ever sold and garments ever offered on the
    /// market. Most operations aim at these so that the interesting paths are taken often; the rest of the time
    /// they aim anywhere.
    uint32 internal _lastClosedDrop;
    uint256[] internal _soldIds;
    uint256[] internal _offeredIds;
    mapping(uint256 tokenId => bool) internal _wasOffered;
    uint256 internal _lastOffered;

    /// @dev Every design that ever got a bid, the last bidder of each, and the last bid made: the garment whose
    /// design it was for and who made it. Taking bids aims at these most of the time.
    bytes32[] public bidDesigns;
    mapping(bytes32 design => bool) internal _hadBids;
    mapping(bytes32 design => address) internal _lastBidderOf;
    uint256 internal _lastBidToken;
    address internal _lastBidder;

    /// @dev What each wallet must hold: money from its sales plus money minted for purchases that did not happen.
    mapping(address account => uint256) public expectedBalance;
    /// @dev Everything the treasuries must have received: first sales, market fees and storage fees. In total,
    /// and for each treasury what came in while it was the one in force.
    uint256 public treasuryIncome;
    mapping(address treasury => uint256) public treasuryIncomeOf;
    /// @dev Everything the brand must have received: its share of every resale. In total, and for each of its
    /// accounts what came in while it was the one receiving.
    uint256 public brandIncome;
    mapping(address brand => uint256) public brandIncomeOf;

    string[] public violations;

    uint256 public earlyPurchases;
    uint256 public publicPurchases;
    uint256 public refusedPurchases;
    uint256 public purchasesRefusedForTheDrop;
    uint256 public offersMade;
    uint256 public resales;
    uint256 public refusedResales;
    uint256 public resalesUnderOneNftApproval;
    uint256 public staleOffersRefused;
    uint256 public offersRefusedForAllTakenBack;
    uint256 public offersRefusedForNftTakenBack;
    uint256 public nftApprovalsCleared;
    uint256 public nftApprovalsReplaced;
    uint256 public paidClaims;
    uint256 public freeClaims;
    uint256 public dropsClosedBeforeOpening;
    uint256 public dropsClosedWhileOpen;
    uint256 public garmentsRelisted;
    uint256 public refusedRelistings;
    uint256 public movesOutside;
    uint256 public bidsPlaced;
    uint256 public bidsWithdrawn;
    uint256 public bidsTaken;
    uint256 public bidsTakenOverAListing;
    uint256 public bidsTakenBetweenGarmentsOfADesign;
    uint256 public refusedBidTakes;
    uint256 public bidTakesRefusedForTheSeller;
    uint256 public bidTakesRefusedExpired;
    uint256 public bidTakesRefusedForThePrice;
    uint256 public bidTakesRefusedForTheNumber;
    uint256 public bidTakesRefusedForTheStorage;
    uint256 public bidTakesRefusedForTheMoney;
    uint256 public bidsTakenBetweenDrops;
    uint256 public bidsRefusedForThePriceInPlace;
    uint256 public brandChanges;
    uint256 public brandProposalsLeftWaiting;
    uint256 public brandChangesAfterWaiting;

    constructor(
        Prenda prenda_,
        Venta venta_,
        Mercado mercado_,
        OpenMarketMock otherMarket_,
        TestUSDT0 usdt_,
        address admin_,
        address operator_,
        address secondTreasury,
        address secondBrand
    ) {
        prenda = prenda_;
        venta = venta_;
        mercado = mercado_;
        otherMarket = otherMarket_;
        usdt = usdt_;
        admin = admin_;
        operator = operator_;
        treasuries = [prenda_.treasury(), secondTreasury];
        treasuryBook = treasuries[0];
        brands = [mercado_.royaltyRecipient(), secondBrand];
        brandBook = brands[0];
        for (uint256 i = 0; i < 5; i++) {
            actors.push(makeAddr(string.concat("actor ", vm.toString(i))));
        }
        snapshotRoot = Hashes.commutativeKeccak256(
            Hashes.commutativeKeccak256(_leaf(actors[0]), _leaf(actors[1])),
            Hashes.commutativeKeccak256(_leaf(actors[2]), _leaf(actors[3]))
        );
    }

    // ------------------------------------------------------------------------------------------------------ books

    function dropBook(uint32 dropId) external view returns (DropBook memory) {
        return _drops[dropId];
    }

    function itemBook(uint256 tokenId) external view returns (ItemBook memory) {
        return _items[tokenId];
    }

    function listingBook(uint256 tokenId) external view returns (ListingBook memory) {
        return _listings[tokenId];
    }

    function bidBook(bytes32 design, address bidder) external view returns (BidBook memory) {
        return _bids[design][bidder];
    }

    /// @dev From the books: whether the offer of a garment can be taken right now, the pause aside. The same
    /// reasons as {_refusal}, without the price a buyer states and without the pause.
    function listingLiveBook(uint256 tokenId) external view returns (bool) {
        ItemBook memory item = _items[tokenId];
        ListingBook memory listing = _listings[tokenId];
        return
            listing.exists &&
            block.timestamp <= listing.expiresAt &&
            item.sold &&
            !item.burned &&
            item.holder == listing.seller &&
            item.moves == listing.moves &&
            _marketApprovedBy(listing.seller, tokenId) &&
            revokedForAllBook[listing.seller] == listing.revokedForAll &&
            revokedForNftBook[tokenId] == listing.revokedForNft;
    }

    function bidDesignCount() external view returns (uint256) {
        return bidDesigns.length;
    }

    function actorCount() external view returns (uint256) {
        return actors.length;
    }

    function violationCount() external view returns (uint256) {
        return violations.length;
    }

    /// @dev The fingerprint the handler gives a garment: all the garments of a drop share it, and so do those of
    /// the drop that comes with it (the first with the second, the third with the fourth...). For the market, the
    /// garments of those two drops are one design, sold in two editions with storage rules of their own.
    function fingerprint(uint256, uint32 dropId) public pure returns (bytes32) {
        return keccak256(abi.encode("design of drops", (dropId + 1) / 2));
    }

    /// @dev A garment of the same design that somebody holds: one of the same drop, starting to look at a place
    /// given by `seed`. It may be the same garment, and it is the same garment when nobody holds any.
    function _sameDesign(uint256 tokenId, uint256 seed) internal view returns (uint256) {
        uint32 dropId = _items[tokenId].dropId;
        // Half of the time, a garment of the other drop of the design, if one is held.
        uint32 sibling = dropId % 2 == 1 ? dropId + 1 : dropId - 1;
        if (seed % 2 == 1 && sibling <= dropCount) {
            uint256 found = _heldInDrop(sibling, seed >> 1);
            if (found != 0) return found;
        }
        uint256 own = _heldInDrop(dropId, seed);
        return own != 0 ? own : tokenId;
    }

    /// @dev A garment of the drop that somebody holds, or zero.
    function _heldInDrop(uint32 dropId, uint256 seed) internal view returns (uint256) {
        DropBook memory drop = _drops[dropId];
        for (uint256 i = 0; i < drop.size; i++) {
            uint256 candidate = drop.firstId + ((seed + i) % drop.size);
            ItemBook memory item = _items[candidate];
            if (item.dropId == dropId && item.sold && !item.burned) return candidate;
        }
        return 0;
    }

    function _actor(uint256 seed) internal view returns (address) {
        return actors[seed % actors.length];
    }

    function _pickItem(uint256 seed) internal view returns (uint256 tokenId, bool ok) {
        if (itemCount == 0) return (0, false);
        return (1 + (seed % itemCount), true);
    }

    /// @dev Three times out of four a garment of `dropId`, when that drop exists; otherwise any garment.
    function _pickInDrop(uint32 dropId, uint256 seed) internal view returns (uint256 tokenId, bool ok) {
        if (itemCount == 0) return (0, false);
        if (dropId != 0 && seed % 4 != 0) return (_drops[dropId].firstId + ((seed >> 8) % _drops[dropId].size), true);
        return (1 + ((seed >> 8) % itemCount), true);
    }

    /// @dev Seven times out of eight a garment from `preferred`, when there is any.
    function _pickFrom(uint256[] storage preferred, uint256 seed) internal view returns (uint256 tokenId, bool ok) {
        if (preferred.length != 0 && seed % 8 != 0) return (preferred[(seed >> 8) % preferred.length], true);
        return _pickItem(seed >> 8);
    }

    /// @dev Half of the time the garment that was offered last, which is the one most likely to have an offer
    /// that still stands; otherwise as {_pickFrom} with the garments ever offered.
    function _pickOffered(uint256 seed) internal view returns (uint256 tokenId, bool ok) {
        if (_lastOffered != 0 && seed % 2 == 0) return (_lastOffered, true);
        return _pickFrom(_offeredIds, seed >> 1);
    }

    function _leaf(address account) internal pure returns (bytes32) {
        return keccak256(bytes.concat(keccak256(abi.encode(account))));
    }

    function _inSnapshot(address account) internal view returns (bool) {
        return account != actors[4];
    }

    function _proofOf(address account) internal view returns (bytes32[] memory proof) {
        if (!_inSnapshot(account)) return new bytes32[](0);
        proof = new bytes32[](2);
        if (account == actors[0] || account == actors[1]) {
            proof[0] = _leaf(account == actors[0] ? actors[1] : actors[0]);
            proof[1] = Hashes.commutativeKeccak256(_leaf(actors[2]), _leaf(actors[3]));
        } else {
            proof[0] = _leaf(account == actors[2] ? actors[3] : actors[2]);
            proof[1] = Hashes.commutativeKeccak256(_leaf(actors[0]), _leaf(actors[1]));
        }
    }

    /// @dev From the books: the holder approved the market for all its NFTs or for this one.
    function _marketApprovedBy(address holder, uint256 tokenId) internal view returns (bool) {
        return approvesMarket[holder] || _items[tokenId].approved == address(mercado);
    }

    /// @dev Money that must have reached the treasury in force.
    function _toTreasury(uint256 amount) internal {
        treasuryIncome += amount;
        treasuryIncomeOf[treasuryBook] += amount;
    }

    /// @dev Money that must have reached the account of the brand.
    function _toBrand(uint256 amount) internal {
        brandIncome += amount;
        brandIncomeOf[brandBook] += amount;
    }

    /// @dev A resale that went through: the seller gets the price minus 3% for the brand and 2% for the treasury.
    function _noteResale(address seller, uint256 price) internal {
        uint256 royalty = (price * 3) / 100;
        uint256 fee = (price * 2) / 100;
        expectedBalance[seller] += price - royalty - fee;
        _toBrand(royalty);
        _toTreasury(fee);
    }

    /// @dev The storage rule, from the books: free until `freeUntil`, then one instalment per full 30 days.
    function _storageFee(uint256 tokenId) internal view returns (uint256) {
        ItemBook memory item = _items[tokenId];
        DropBook memory drop = _drops[item.dropId];
        if (block.timestamp < uint256(item.freeUntil) + 30 days) return 0;
        uint256 fee = ((block.timestamp - item.freeUntil) / 30 days) * drop.feePerPeriod;
        return fee > drop.maxFee ? drop.maxFee : fee;
    }

    // ------------------------------------------------------------------------------------------------- first sale

    function createDrop(
        uint256 count,
        uint80 price,
        bool withEarlyWindow,
        uint32 freePeriod,
        uint80 feePerPeriod,
        uint80 maxFee
    ) external {
        count = bound(count, 1, 3);
        price = uint80(bound(price, MIN_PRICE, MAX_PRICE));
        freePeriod = uint32(bound(freePeriod, 0, 200 days));
        feePerPeriod = uint80(bound(feePerPeriod, 0, 20 * 10 ** 6));
        maxFee = feePerPeriod == 0 ? 0 : uint80(bound(maxFee, feePerPeriod, MAX_STORAGE));

        uint48 earlyStart = uint48(block.timestamp + DELAY);
        uint48 publicStart = withEarlyWindow ? earlyStart + EARLY_WINDOW : earlyStart;
        Venta.NewItem[] memory items = new Venta.NewItem[](count);
        for (uint256 i = 0; i < count; i++) {
            uint256 tokenId = itemCount + 1 + i;
            items[i] = Venta.NewItem({
                tokenId: tokenId,
                price: price + uint80(i),
                contentHash: fingerprint(tokenId, dropCount + 1)
            });
        }

        vm.prank(operator);
        try
            venta.createDrop(
                earlyStart,
                publicStart,
                withEarlyWindow ? snapshotRoot : bytes32(0),
                Prenda.StorageTerms({freePeriod: freePeriod, feePerPeriod: feePerPeriod, maxFee: maxFee}),
                items
            )
        returns (uint32 dropId) {
            dropCount += 1;
            if (dropId != dropCount) violations.push("drop ids do not count up");
            _drops[dropId] = DropBook({
                earlyStart: earlyStart,
                publicStart: publicStart,
                hasEarlyWindow: withEarlyWindow,
                closed: false,
                freePeriod: freePeriod,
                feePerPeriod: feePerPeriod,
                maxFee: maxFee,
                firstId: itemCount + 1,
                size: count
            });
            for (uint256 i = 0; i < count; i++) {
                _items[itemCount + 1 + i].dropId = dropId;
                _items[itemCount + 1 + i].price = price + uint80(i);
            }
            itemCount += count;
        } catch {
            violations.push("a valid drop could not be created");
        }
    }

    /// @dev A drop can be closed at any moment, by the operator or by the administration, but only once.
    function closeDrop(uint256 dropSeed, bool byAdmin) external {
        if (dropCount == 0) return;
        uint32 dropId = dropSeed % 4 == 0 ? dropCount : uint32(1 + ((dropSeed >> 8) % dropCount));
        DropBook memory drop = _drops[dropId];
        bool expected = !drop.closed;

        vm.prank(byAdmin ? admin : operator);
        try venta.closeDrop(dropId) {
            if (!expected) violations.push("a drop was closed twice");
            _drops[dropId].closed = true;
            _lastClosedDrop = dropId;
            if (block.timestamp < drop.earlyStart) dropsClosedBeforeOpening += 1;
            else dropsClosedWhileOpen += 1;
        } catch {
            if (expected) violations.push("a drop could not be closed");
        }
    }

    /**
     * @dev Tries to put a number that was already in a drop into a new drop. It must work only for a garment that
     * was not sold and whose drop was closed; then the garment takes the price, the dates and the fingerprint of
     * the new drop.
     */
    function createDropWithAUsedNumber(uint256 tokenSeed, uint80 price, bool withEarlyWindow) external {
        (uint256 tokenId, bool ok) = _pickInDrop(_lastClosedDrop, tokenSeed);
        if (!ok) return;
        ItemBook memory item = _items[tokenId];
        price = uint80(bound(price, MIN_PRICE, MAX_PRICE));
        bool expected = !item.sold && _drops[item.dropId].closed;

        uint48 earlyStart = uint48(block.timestamp + DELAY);
        uint48 publicStart = withEarlyWindow ? earlyStart + EARLY_WINDOW : earlyStart;
        Venta.NewItem[] memory items = new Venta.NewItem[](1);
        items[0] = Venta.NewItem({tokenId: tokenId, price: price, contentHash: fingerprint(tokenId, dropCount + 1)});

        vm.prank(operator);
        try
            venta.createDrop(
                earlyStart,
                publicStart,
                withEarlyWindow ? snapshotRoot : bytes32(0),
                Prenda.StorageTerms({freePeriod: 0, feePerPeriod: 0, maxFee: 0}),
                items
            )
        returns (uint32 dropId) {
            if (!expected) violations.push("a number that was sold, or is in an open drop, went into a new drop");
            dropCount += 1;
            if (dropId != dropCount) violations.push("drop ids do not count up");
            _drops[dropId] = DropBook({
                earlyStart: earlyStart,
                publicStart: publicStart,
                hasEarlyWindow: withEarlyWindow,
                closed: false,
                freePeriod: 0,
                feePerPeriod: 0,
                maxFee: 0,
                firstId: tokenId,
                size: 1
            });
            _items[tokenId].dropId = dropId;
            _items[tokenId].price = price;
            garmentsRelisted += 1;
        } catch {
            if (expected) violations.push("an unsold garment of a closed drop could not go into a new drop");
            refusedRelistings += 1;
        }
    }

    function buyFirstSale(uint256 tokenSeed, uint256 buyerSeed, uint256 trick) external {
        (uint256 tokenId, bool ok) = _pickInDrop(dropCount, tokenSeed);
        if (!ok) return;
        ItemBook memory item = _items[tokenId];
        DropBook memory drop = _drops[item.dropId];
        address buyer = _actor(buyerSeed);

        // One time in eight the buyer states a price that is not the price of the garment, and one time in eight
        // a drop picked at random, which is seldom the drop of the garment.
        uint256 statedPrice = trick % 8 == 0 ? uint256(item.price) + 1 + (trick % 5) : item.price;
        uint32 statedDrop = (trick >> 8) % 8 == 0 ? uint32((trick >> 16) % (uint256(dropCount) + 2)) : item.dropId;
        bool early = block.timestamp < drop.publicStart;
        bool expectedButForTheDrop = !drop.closed &&
            !item.sold &&
            block.timestamp >= drop.earlyStart &&
            statedPrice == item.price &&
            (!early || (_inSnapshot(buyer) && !_boughtEarly[item.dropId][buyer])) &&
            !pausedBook;
        bool expected = expectedButForTheDrop && statedDrop == item.dropId;

        vm.startPrank(buyer);
        usdt.mint(statedPrice);
        usdt.approve(address(venta), statedPrice);
        try venta.buy(tokenId, statedDrop, statedPrice, _proofOf(buyer)) {
            if (!expected) violations.push("a first sale that should have failed went through");
            _items[tokenId].sold = true;
            _items[tokenId].holder = buyer;
            _items[tokenId].freeUntil = uint48(block.timestamp + drop.freePeriod);
            _soldIds.push(tokenId);
            liveCount += 1;
            _toTreasury(statedPrice);
            if (early) {
                _boughtEarly[item.dropId][buyer] = true;
                earlyPurchases += 1;
            } else {
                publicPurchases += 1;
            }
        } catch {
            if (expected) violations.push("a valid first sale failed");
            if (expectedButForTheDrop && !expected) purchasesRefusedForTheDrop += 1;
            expectedBalance[buyer] += statedPrice;
            refusedPurchases += 1;
        }
        usdt.approve(address(venta), 0);
        vm.stopPrank();
    }

    // ----------------------------------------------------------------------------------------------------- market

    function approveMarket(uint256 actorSeed, bool approved) external {
        address actor = _actor(actorSeed);
        vm.prank(actor);
        prenda.setApprovalForAll(address(mercado), approved);
        if (!approved && approvesMarket[actor]) revokedForAllBook[actor] += 1;
        approvesMarket[actor] = approved;
    }

    /// @dev The holder approves the market for one NFT only (half of the time), gives that approval to the other
    /// market, or clears it.
    function approveMarketForOneNft(uint256 tokenSeed, uint256 choice) external {
        (uint256 tokenId, bool ok) = _pickFrom(_soldIds, tokenSeed);
        if (!ok) return;
        ItemBook memory item = _items[tokenId];
        if (!item.sold || item.burned) return;
        address to = choice % 4 == 0 ? address(0) : choice % 4 == 1 ? address(otherMarket) : address(mercado);

        vm.prank(item.holder);
        prenda.approve(to, tokenId);
        _noteApprovalOfOneNft(tokenId, to);
    }

    /// @dev Books for the approval of one NFT: it counts as taken back from the market when the market had it and
    /// it is cleared or goes to somebody else.
    function _noteApprovalOfOneNft(uint256 tokenId, address to) internal {
        if (_items[tokenId].approved == address(mercado) && to != address(mercado)) {
            revokedForNftBook[tokenId] += 1;
            if (to == address(0)) nftApprovalsCleared += 1;
            else nftApprovalsReplaced += 1;
        }
        _items[tokenId].approved = to;
    }

    /**
     * @dev A seller with an open offer takes an approval back from the market and gives it again right away. With
     * `mode` 0 it is the approval for all its NFTs; with 1 the approval of the NFT on offer, cleared and given
     * again; with 2 that same approval, given to the other market and back. The offer must be dead from then on.
     */
    function takeApprovalBackAndGiveItAgain(uint256 tokenSeed, uint256 mode) external {
        (uint256 tokenId, bool ok) = _pickOffered(tokenSeed);
        if (!ok) return;
        ListingBook memory listing = _listings[tokenId];
        if (!listing.exists) return;
        mode = mode % 3;

        if (mode == 0) {
            if (!approvesMarket[listing.seller]) return;
            vm.startPrank(listing.seller);
            prenda.setApprovalForAll(address(mercado), false);
            prenda.setApprovalForAll(address(mercado), true);
            vm.stopPrank();
            revokedForAllBook[listing.seller] += 1;
            return;
        }

        // Only the holder can touch the approval of the NFT, and there has to be one to take back.
        ItemBook memory item = _items[tokenId];
        if (!item.sold || item.burned || item.holder != listing.seller || item.approved != address(mercado)) return;
        address through = mode == 1 ? address(0) : address(otherMarket);
        vm.startPrank(listing.seller);
        prenda.approve(through, tokenId);
        prenda.approve(address(mercado), tokenId);
        vm.stopPrank();
        _noteApprovalOfOneNft(tokenId, through);
        _noteApprovalOfOneNft(tokenId, address(mercado));
    }

    function list(uint256 tokenSeed, uint80 price, uint48 duration, bool byHolder, uint256 otherSeed) external {
        (uint256 tokenId, bool ok) = _pickFrom(_soldIds, tokenSeed);
        if (!ok) return;
        ItemBook memory item = _items[tokenId];
        price = uint80(bound(price, MIN_PRICE, MAX_PRICE));
        uint48 expiresAt = uint48(block.timestamp + bound(duration, 1, MAX_LISTING));
        bool alive = item.sold && !item.burned;
        address caller = byHolder && alive ? item.holder : _actor(otherSeed);
        if (otherSeed % 2 == 0) {
            vm.prank(caller);
            prenda.setApprovalForAll(address(mercado), true);
            approvesMarket[caller] = true;
        }
        bool expected = alive && caller == item.holder && _marketApprovedBy(caller, tokenId);

        vm.prank(caller);
        try mercado.list(tokenId, price, expiresAt) {
            if (!expected) violations.push("an offer was made by someone who could not make it");
            _noteOffer(tokenId, caller, price, expiresAt);
        } catch {
            if (expected) violations.push("a valid offer could not be made");
        }
    }

    /// @dev A holder that does not approve the market for all its NFTs approves it for one of them and offers it.
    function offerUnderTheApprovalOfOneNft(uint256 tokenSeed, uint80 price, uint48 duration) external {
        (uint256 tokenId, bool ok) = _pickFrom(_soldIds, tokenSeed);
        if (!ok) return;
        address holder = _items[tokenId].holder;
        if (!_items[tokenId].sold || _items[tokenId].burned) return;
        price = uint80(bound(price, MIN_PRICE, MAX_PRICE));
        uint48 expiresAt = uint48(block.timestamp + bound(duration, 1, MAX_LISTING));

        vm.startPrank(holder);
        if (approvesMarket[holder]) {
            prenda.setApprovalForAll(address(mercado), false);
            revokedForAllBook[holder] += 1;
            approvesMarket[holder] = false;
        }
        prenda.approve(address(mercado), tokenId);
        _noteApprovalOfOneNft(tokenId, address(mercado));
        try mercado.list(tokenId, price, expiresAt) {
            _noteOffer(tokenId, holder, price, expiresAt);
        } catch {
            violations.push("a valid offer under the approval of one NFT could not be made");
        }
        vm.stopPrank();
    }

    /// @dev Books for an offer that was just made: it records what the market must have recorded.
    function _noteOffer(uint256 tokenId, address seller, uint80 price, uint48 expiresAt) internal {
        _listings[tokenId] = ListingBook({
            exists: true,
            seller: seller,
            price: price,
            expiresAt: expiresAt,
            moves: _items[tokenId].moves,
            revokedForAll: revokedForAllBook[seller],
            revokedForNft: revokedForNftBook[tokenId]
        });
        if (!_wasOffered[tokenId]) {
            _wasOffered[tokenId] = true;
            _offeredIds.push(tokenId);
        }
        _lastOffered = tokenId;
        offersMade += 1;
    }

    function cancelListing(uint256 tokenSeed, bool bySeller, uint256 otherSeed) external {
        (uint256 tokenId, bool ok) = _pickOffered(tokenSeed);
        if (!ok) return;
        ListingBook memory listing = _listings[tokenId];
        address caller = bySeller && listing.exists ? listing.seller : _actor(otherSeed);
        bool expected = listing.exists && caller == listing.seller;

        vm.prank(caller);
        try mercado.cancel(tokenId) {
            if (!expected) violations.push("an offer was withdrawn by someone who did not make it");
            delete _listings[tokenId];
        } catch {
            if (expected) violations.push("a seller could not withdraw an offer");
        }
    }

    function buyOnMarket(uint256 tokenSeed, uint256 buyerSeed, uint256 priceTrick) external {
        (uint256 tokenId, bool ok) = _pickOffered(tokenSeed);
        if (!ok) return;
        ListingBook memory listing = _listings[tokenId];
        address buyer = _actor(buyerSeed);
        // The buyer brings the listed price, or a small price when nothing is listed or to try a wrong price.
        uint256 statedPrice = !listing.exists || priceTrick % 8 == 0
            ? uint256(MIN_PRICE) + (priceTrick % 7)
            : listing.price;
        Refusal refusal = _refusal(tokenId, statedPrice);

        vm.startPrank(buyer);
        usdt.mint(statedPrice);
        usdt.approve(address(mercado), statedPrice);
        try mercado.buy(tokenId, statedPrice) {
            if (refusal != Refusal.None) violations.push("a resale that should have failed went through");
            _noteResale(listing.seller, statedPrice);
            if (!approvesMarket[listing.seller]) resalesUnderOneNftApproval += 1;
            _items[tokenId].holder = buyer;
            _items[tokenId].moves += 1;
            _items[tokenId].approved = address(0);
            delete _listings[tokenId];
            resales += 1;
        } catch {
            if (refusal == Refusal.None) violations.push("a valid resale failed");
            else if (refusal == Refusal.Hands) staleOffersRefused += 1;
            else if (refusal == Refusal.ForAllTakenBack) offersRefusedForAllTakenBack += 1;
            else if (refusal == Refusal.NftTakenBack) offersRefusedForNftTakenBack += 1;
            expectedBalance[buyer] += statedPrice;
            refusedResales += 1;
        }
        usdt.approve(address(mercado), 0);
        vm.stopPrank();
    }

    /// @dev From the books: whether the offer of `tokenId` can be taken at `statedPrice`, and if not, why.
    function _refusal(uint256 tokenId, uint256 statedPrice) internal view returns (Refusal) {
        ItemBook memory item = _items[tokenId];
        ListingBook memory listing = _listings[tokenId];
        // Everything about the offer itself, the NFT and the pause...
        if (
            !listing.exists ||
            block.timestamp > listing.expiresAt ||
            statedPrice != listing.price ||
            !item.sold ||
            item.burned ||
            pausedBook
        ) return Refusal.Offer;
        // ...the NFT is still in the hands it was in...
        if (item.holder != listing.seller || item.moves != listing.moves) return Refusal.Hands;
        // ...the market can still move it...
        if (!_marketApprovedBy(listing.seller, tokenId)) return Refusal.NotApproved;
        // ...and since the offer was made the seller took back neither the approval for all nor the one of the NFT.
        if (revokedForAllBook[listing.seller] != listing.revokedForAll) return Refusal.ForAllTakenBack;
        if (revokedForNftBook[tokenId] != listing.revokedForNft) return Refusal.NftTakenBack;
        return Refusal.None;
    }

    // ------------------------------------------------------------------------------------------------------- bids

    /// @dev Somebody bids for the design of a garment, or changes the bid they had for it. It always works.
    function placeBid(uint256 tokenSeed, uint256 bidderSeed, uint80 price, uint48 duration, uint80 storageSeed) external {
        (uint256 tokenId, bool ok) = _pickFrom(_soldIds, tokenSeed);
        if (!ok) return;
        _placeBid(tokenId, bidderSeed, price, duration, storageSeed);
    }

    /// @dev Somebody bids for the design of the garment that was offered last on the market.
    function placeBidForTheLastOffered(uint256 bidderSeed, uint80 price, uint48 duration, uint80 storageSeed) external {
        if (_lastOffered == 0) return;
        _placeBid(_lastOffered, bidderSeed, price, duration, storageSeed);
    }

    function _placeBid(uint256 tokenId, uint256 bidderSeed, uint80 price, uint48 duration, uint80 storageSeed) internal {
        bytes32 design = fingerprint(tokenId, _items[tokenId].dropId);
        address bidder = _actor(bidderSeed);
        price = uint80(bound(price, MIN_PRICE, MAX_PRICE));
        // Half of the bids last a few hours at most, so that some run out before anybody takes them.
        uint48 expiresAt = uint48(block.timestamp + bound(duration >> 1, 1, duration % 2 == 0 ? 6 hours : MAX_BID));
        // Three bids in four accept whatever the storage of a garment can cost. Of the others, one in four accepts
        // only garments whose storage is free for ever, and the rest up to some amount.
        uint80 maxStorageFee = MAX_STORAGE;
        if (storageSeed % 4 == 3) {
            maxStorageFee = (storageSeed >> 2) % 4 == 0 ? 0 : uint80(bound(storageSeed >> 4, 0, MAX_STORAGE));
        }
        // Three bids in four accept a garment of any number; the others, only the garment the bid was made for,
        // or only the numbers up to it.
        uint256 firstTokenId = 0;
        uint256 lastTokenId = type(uint256).max;
        if ((storageSeed >> 40) % 4 == 3) {
            lastTokenId = tokenId;
            if ((storageSeed >> 42) % 2 == 0) firstTokenId = tokenId;
        }

        // The bidder names the price of the bid they have in place, as the market asks. One time in eight they name
        // another, as somebody would whose bid was taken or changed since they last looked: that bid must fail.
        uint80 inPlace = _bids[design][bidder].exists ? _bids[design][bidder].price : 0;
        uint80 named = inPlace;
        if ((storageSeed >> 44) % 8 == 7) {
            named = (storageSeed >> 47) % 2 == 0 || inPlace == 0 ? inPlace + 1 : 0;
            vm.prank(bidder);
            try mercado.bid(design, price, expiresAt, maxStorageFee, firstTokenId, lastTokenId, named) {
                violations.push("a bid went through naming a price that is not the one of the bid in place");
            } catch (bytes memory reason) {
                if (bytes4(reason) == Mercado.BidNotAsExpected.selector) bidsRefusedForThePriceInPlace += 1;
                else violations.push("a bid naming another price in place failed for another reason");
            }
            return;
        }

        vm.prank(bidder);
        try mercado.bid(design, price, expiresAt, maxStorageFee, firstTokenId, lastTokenId, named) {
            _bids[design][bidder] = BidBook({
                exists: true,
                price: price,
                expiresAt: expiresAt,
                maxStorageFee: maxStorageFee,
                firstTokenId: firstTokenId,
                lastTokenId: lastTokenId
            });
            if (!_hadBids[design]) {
                _hadBids[design] = true;
                bidDesigns.push(design);
            }
            _lastBidderOf[design] = bidder;
            _lastBidToken = tokenId;
            _lastBidder = bidder;
            bidsPlaced += 1;
        } catch {
            violations.push("a valid bid could not be made");
        }
    }

    /// @dev Somebody withdraws a bid: half of the time the last one made, otherwise any. Only a bid that exists
    /// can be withdrawn, expired or not, and only by whoever made it.
    function withdrawBid(uint256 designSeed, uint256 bidderSeed) external {
        if (bidDesigns.length == 0) return;
        bytes32 design;
        address bidder;
        if (designSeed % 2 == 0 && _lastBidToken != 0) {
            design = fingerprint(_lastBidToken, _items[_lastBidToken].dropId);
            bidder = _lastBidder;
        } else {
            design = bidDesigns[(designSeed >> 1) % bidDesigns.length];
            bidder = bidderSeed % 2 == 0 ? _lastBidderOf[design] : _actor(bidderSeed >> 1);
        }
        bool expected = _bids[design][bidder].exists;

        vm.prank(bidder);
        try mercado.cancelBid(design) {
            if (!expected) violations.push("a bid that does not exist was withdrawn");
            delete _bids[design][bidder];
            bidsWithdrawn += 1;
        } catch {
            if (expected) violations.push("a bidder could not withdraw a bid");
        }
    }

    /// @dev One attempt to take a bid, and what the books say about everything the market looks at, in the order
    /// in which it looks.
    struct BidTake {
        uint256 tokenId;
        bytes32 design;
        address bidder;
        address caller;
        uint256 statedPrice;
        bool aimed;
        bool alive;
        bool byHolder;
        bool approved;
        bool bidExists;
        bool inTime;
        bool rightPrice;
        bool numberAccepted;
        bool storageAccepted;
        bool funded;
    }

    /**
     * @dev A holder sells a garment to a bidder. `trick` decides how, in fields of bits:
     * - bit 0: aim at the last bid made, that is, at its bidder and at a garment of its design;
     * - bits 1 to 7: which garment of that design, unless bit 40 asks for the very garment the bid was made for;
     * - bits 8 to 15: who calls, the holder or, one time in eight, somebody else;
     * - bit 16: clear for the caller to approve the market first;
     * - bits 24 to 31: the price the caller states, the one of the bid or, one time in five, another;
     * - bits 32 to 39: whether the bidder has the money, which is the case seven times in eight.
     */
    function takeBid(uint256 tokenSeed, uint256 bidderSeed, uint256 trick) external {
        BidTake memory take;
        if (!_prepareBidTake(take, tokenSeed, bidderSeed, trick)) return;
        // What the market must answer: nothing if the sale goes through, otherwise the first thing that stops it.
        bytes4 refusal = _bidRefusal(take);

        if (take.funded) {
            vm.startPrank(take.bidder);
            usdt.mint(take.statedPrice);
            usdt.approve(address(mercado), take.statedPrice);
            vm.stopPrank();
        }
        vm.prank(take.caller);
        try mercado.acceptBid(take.tokenId, take.bidder, take.statedPrice) {
            if (refusal != bytes4(0)) violations.push("a bid that should not have been taken was taken");
            _noteBidTaken(take);
        } catch (bytes memory reason) {
            if (refusal == bytes4(0)) violations.push("a valid bid could not be taken");
            else if (bytes4(reason) != refusal) violations.push("a bid was refused for another reason than the books say");
            _noteBidRefused(take, refusal);
        }
        vm.prank(take.bidder);
        usdt.approve(address(mercado), 0);
    }

    /// @dev From the books: the error the market must answer to this attempt, or nothing if the sale must go
    /// through. The checks are in the order of the contract, and the first one that fails decides.
    function _bidRefusal(BidTake memory take) internal view returns (bytes4) {
        if (!take.alive) return IERC721Errors.ERC721NonexistentToken.selector;
        if (!take.byHolder) return Mercado.NotHolder.selector;
        if (!take.approved) return Mercado.MarketNotApproved.selector;
        if (!take.bidExists) return Mercado.NoBid.selector;
        if (!take.inTime) return Mercado.BidExpired.selector;
        if (!take.rightPrice) return Mercado.PriceNotAsExpected.selector;
        if (!take.numberAccepted) return Mercado.TokenOutsideBid.selector;
        if (!take.storageAccepted) return Mercado.StorageCeilingAboveBid.selector;
        // The money is taken before the NFT moves, and it is the move of the NFT that the pause stops.
        if (!take.funded) return IERC20Errors.ERC20InsufficientAllowance.selector;
        if (pausedBook) return Pausable.EnforcedPause.selector;
        return bytes4(0);
    }

    /// @dev Picks the garment, the bidder and the caller, and works out from the books everything the market
    /// will look at. False when there is no garment to pick.
    function _prepareBidTake(
        BidTake memory take,
        uint256 tokenSeed,
        uint256 bidderSeed,
        uint256 trick
    ) internal returns (bool) {
        take.aimed = trick % 2 == 1 && _lastBidToken != 0;
        if (take.aimed) {
            take.tokenId = (trick >> 40) % 2 == 1 ? _lastBidToken : _sameDesign(_lastBidToken, (trick >> 1) % 128);
            take.bidder = _lastBidder;
        } else {
            bool ok;
            (take.tokenId, ok) = _pickFrom(_soldIds, tokenSeed);
            if (!ok) return false;
            address last = _lastBidderOf[fingerprint(take.tokenId, _items[take.tokenId].dropId)];
            take.bidder = last != address(0) && bidderSeed % 4 != 0 ? last : _actor(bidderSeed >> 2);
        }
        ItemBook memory item = _items[take.tokenId];
        take.design = fingerprint(take.tokenId, item.dropId);
        BidBook memory taken = _bids[take.design][take.bidder];
        take.alive = item.sold && !item.burned;
        take.caller = take.alive && ((trick >> 8) & 0xff) % 8 != 0 ? item.holder : _actor(bidderSeed >> 8);
        if (((trick >> 16) & 0xff) % 2 == 0) {
            vm.prank(take.caller);
            prenda.setApprovalForAll(address(mercado), true);
            approvesMarket[take.caller] = true;
        }
        take.statedPrice = taken.exists && ((trick >> 24) & 0xff) % 5 != 0
            ? taken.price
            : uint256(MIN_PRICE) + (((trick >> 24) & 0xff) % 7);
        take.funded = ((trick >> 32) & 0xff) % 8 != 0;

        take.byHolder = take.caller == item.holder;
        take.approved = _marketApprovedBy(take.caller, take.tokenId);
        take.bidExists = taken.exists;
        take.inTime = block.timestamp <= taken.expiresAt;
        take.rightPrice = take.statedPrice == taken.price;
        take.numberAccepted = take.tokenId >= taken.firstTokenId && take.tokenId <= taken.lastTokenId;
        // The ceiling of the storage of a garment is the one of the drop it was sold in.
        take.storageAccepted = _drops[item.dropId].maxFee <= taken.maxStorageFee;
        return true;
    }

    /// @dev Books for a bid that was taken: the money, the NFT, the bid used up and the listing of the NFT gone.
    function _noteBidTaken(BidTake memory take) internal {
        _noteResale(take.caller, take.statedPrice);
        if (_listings[take.tokenId].exists) bidsTakenOverAListing += 1;
        if (take.aimed && take.tokenId != _lastBidToken) {
            bidsTakenBetweenGarmentsOfADesign += 1;
            if (_items[take.tokenId].dropId != _items[_lastBidToken].dropId) bidsTakenBetweenDrops += 1;
        }
        _items[take.tokenId].holder = take.bidder;
        _items[take.tokenId].moves += 1;
        _items[take.tokenId].approved = address(0);
        delete _listings[take.tokenId];
        delete _bids[take.design][take.bidder];
        bidsTaken += 1;
    }

    /// @dev Books for a bid that could not be taken: the bidder keeps the money, and the reason is counted.
    function _noteBidRefused(BidTake memory take, bytes4 refusal) internal {
        if (take.funded) expectedBalance[take.bidder] += take.statedPrice;
        refusedBidTakes += 1;
        if (
            refusal == IERC721Errors.ERC721NonexistentToken.selector ||
            refusal == Mercado.NotHolder.selector ||
            refusal == Mercado.MarketNotApproved.selector
        ) bidTakesRefusedForTheSeller += 1;
        else if (refusal == Mercado.BidExpired.selector) bidTakesRefusedExpired += 1;
        else if (refusal == Mercado.PriceNotAsExpected.selector) bidTakesRefusedForThePrice += 1;
        else if (refusal == Mercado.TokenOutsideBid.selector) bidTakesRefusedForTheNumber += 1;
        else if (refusal == Mercado.StorageCeilingAboveBid.selector) bidTakesRefusedForTheStorage += 1;
        else if (refusal == IERC20Errors.ERC20InsufficientAllowance.selector) bidTakesRefusedForTheMoney += 1;
    }

    /// @dev The NFT changes hands through the other market, and maybe comes back. Its offer here is left behind.
    function moveOutside(uint256 tokenSeed, uint256 toSeed, bool andBack) external {
        (uint256 tokenId, bool ok) = _pickOffered(tokenSeed);
        if (!ok) return;
        ItemBook memory item = _items[tokenId];
        if (!item.sold || item.burned || pausedBook) return;
        address to = _actor(toSeed);

        vm.prank(item.holder);
        prenda.setApprovalForAll(address(otherMarket), true);
        otherMarket.move(item.holder, to, tokenId);
        _items[tokenId].moves += 1;
        _items[tokenId].approved = address(0);
        if (andBack) {
            vm.prank(to);
            prenda.setApprovalForAll(address(otherMarket), true);
            otherMarket.move(to, item.holder, tokenId);
            _items[tokenId].moves += 1;
        } else {
            _items[tokenId].holder = to;
        }
        movesOutside += 1;
    }

    // ----------------------------------------------------------------------------------------------------- claims

    function claim(uint256 tokenSeed) external {
        (uint256 tokenId, bool ok) = _pickFrom(_soldIds, tokenSeed);
        if (!ok) return;
        ItemBook memory item = _items[tokenId];
        if (!item.sold || item.burned) return;
        uint256 fee = _storageFee(tokenId);
        if (prenda.storageFeeOf(tokenId) != fee) violations.push("the storage fee is not what the drop promised");

        vm.startPrank(item.holder);
        usdt.mint(fee);
        usdt.approve(address(prenda), fee);
        try prenda.claim(tokenId, fee, bytes32(tokenId)) {
            _items[tokenId].burned = true;
            _items[tokenId].approved = address(0);
            liveCount -= 1;
            _toTreasury(fee);
            if (fee == 0) freeClaims += 1;
            else paidClaims += 1;
        } catch {
            violations.push("a holder could not claim");
            expectedBalance[item.holder] += fee;
        }
        vm.stopPrank();
    }

    // ------------------------------------------------------------------------------------ things nobody may do

    function tryWhatMustFail(uint256 tokenSeed, uint256 actorSeed, uint256 otherSeed) external {
        address actor = _actor(actorSeed);
        address other = _actor(otherSeed);

        // Only the operator creates drops, only the operator and the administration close them, and only the
        // administration names the operator.
        Venta.NewItem[] memory items = new Venta.NewItem[](1);
        items[0] = Venta.NewItem({tokenId: itemCount + 1, price: MIN_PRICE, contentHash: keccak256("x")});
        uint48 start = uint48(block.timestamp + DELAY);
        vm.prank(actor);
        try venta.createDrop(start, start, bytes32(0), Prenda.StorageTerms(0, 0, 0), items) {
            violations.push("someone who is not the operator created a drop");
        } catch {}
        if (dropCount != 0) {
            vm.prank(actor);
            try venta.closeDrop(uint32(1 + (otherSeed % dropCount))) {
                violations.push("someone who is neither the operator nor the administration closed a drop");
            } catch {}
        }
        vm.prank(actor);
        try venta.setOperator(actor) {
            violations.push("someone who is not the administration named the operator");
        } catch {}

        // Only the account that receives the share of the brand hands it over, and only to an account that accepts.
        vm.prank(actor);
        try mercado.proposeRoyaltyRecipient(actor) {
            violations.push("someone who is not the brand proposed a new account for the brand");
        } catch {}
        vm.prank(actor);
        try mercado.acceptRoyaltyRecipient() {
            violations.push("someone who was not proposed became the account of the brand");
        } catch {}
        // An account that was proposed and has not accepted decides nothing yet, and the account in force cannot
        // accept a proposal made to another.
        if (pendingBrandBook != brandBook) {
            if (pendingBrandBook != address(0)) {
                vm.prank(pendingBrandBook);
                try mercado.proposeRoyaltyRecipient(actor) {
                    violations.push("an account proposed for the brand proposed another before accepting");
                } catch {}
            }
            vm.prank(brandBook);
            try mercado.acceptRoyaltyRecipient() {
                violations.push("the account of the brand accepted a proposal that was not made to it");
            } catch {}
        }

        (uint256 tokenId, bool ok) = _pickItem(tokenSeed);
        if (!ok) return;
        ItemBook memory item = _items[tokenId];
        if (!item.sold || item.burned) return;

        // Nobody moves an NFT outside a market, not even its holder, and nobody claims for somebody else.
        vm.prank(actor);
        try prenda.transferFrom(item.holder, other, tokenId) {
            violations.push("an NFT moved outside the market");
        } catch {}
        if (actor != item.holder) {
            vm.prank(actor);
            try prenda.claim(tokenId, type(uint256).max, bytes32(tokenId)) {
                violations.push("someone claimed a garment that is not theirs");
            } catch {}
        }
    }

    // --------------------------------------------------------------------------------------------- administration

    function setPaused(bool paused) external {
        if (paused == pausedBook) return;
        vm.prank(admin);
        if (paused) prenda.pause();
        else prenda.unpause();
        pausedBook = paused;
    }

    function changeTreasury(uint256 seed) external {
        address next = treasuries[seed % 2];
        vm.prank(admin);
        prenda.proposeTreasury(next);
        vm.prank(next);
        prenda.acceptTreasury();
        treasuryBook = next;
    }

    /// @dev The account of the brand hands the share over to the other one, which accepts.
    function changeBrand(uint256 seed) external {
        address next = brands[seed % 2];
        vm.prank(brandBook);
        mercado.proposeRoyaltyRecipient(next);
        vm.prank(next);
        mercado.acceptRoyaltyRecipient();
        brandBook = next;
        pendingBrandBook = address(0);
        brandChanges += 1;
    }

    /// @dev The account of the brand proposes one of the two accounts, or withdraws the proposal, and nobody
    /// accepts yet: until somebody does, the share of the brand keeps going where it went.
    function proposeBrand(uint256 seed) external {
        address next = seed % 4 == 0 ? address(0) : brands[(seed >> 2) % 2];
        vm.prank(brandBook);
        mercado.proposeRoyaltyRecipient(next);
        pendingBrandBook = next;
        if (next != address(0)) brandProposalsLeftWaiting += 1;
    }

    /// @dev The account that was proposed accepts, if a proposal is waiting.
    function acceptBrand() external {
        address next = pendingBrandBook;
        if (next == address(0)) return;
        vm.prank(next);
        mercado.acceptRoyaltyRecipient();
        brandBook = next;
        pendingBrandBook = address(0);
        brandChanges += 1;
        brandChangesAfterWaiting += 1;
    }

    function letTimePass(uint32 time, bool long_) external {
        vm.warp(block.timestamp + bound(time, 1, long_ ? 90 days : 4 hours));
    }

    /// @dev Moves the clock to the moment the last drop opens, if that is still ahead.
    function waitForTheLastDropToOpen() external {
        if (dropCount == 0) return;
        uint48 opening = _drops[dropCount].earlyStart;
        if (block.timestamp < opening) vm.warp(opening);
    }
}

contract ArchivoInvariantTest is Test {
    address internal admin = makeAddr("admin");
    address internal operator = makeAddr("operator");
    address internal treasury = makeAddr("treasury");
    address internal secondTreasury = makeAddr("second treasury");
    address internal brand = makeAddr("brand");
    address internal secondBrand = makeAddr("second brand");

    TestUSDT0 internal usdt;
    Prenda internal prenda;
    Venta internal venta;
    Mercado internal mercado;
    OpenMarketMock internal otherMarket;
    ArchivoHandler internal handler;

    function setUp() public {
        usdt = new TestUSDT0();
        prenda = new Prenda("Allka Archivo", "ALLKA", usdt, treasury, admin, "https://example.test/nft/");
        venta = new Venta(prenda, operator, 1 hours, 10 * 10 ** 6, 100 * 10 ** 6);
        mercado = new Mercado(prenda, 10 * 10 ** 6, brand);
        otherMarket = new OpenMarketMock(prenda);
        vm.startPrank(admin);
        prenda.setMinter(address(venta), true);
        prenda.authorizeMarket(address(mercado));
        prenda.authorizeMarket(address(otherMarket));
        vm.stopPrank();

        handler = new ArchivoHandler(
            prenda,
            venta,
            mercado,
            otherMarket,
            usdt,
            admin,
            operator,
            secondTreasury,
            secondBrand
        );

        bytes4[] memory selectors = new bytes4[](24);
        selectors[0] = ArchivoHandler.createDrop.selector;
        selectors[1] = ArchivoHandler.closeDrop.selector;
        selectors[2] = ArchivoHandler.createDropWithAUsedNumber.selector;
        selectors[3] = ArchivoHandler.buyFirstSale.selector;
        selectors[4] = ArchivoHandler.approveMarket.selector;
        selectors[5] = ArchivoHandler.approveMarketForOneNft.selector;
        selectors[6] = ArchivoHandler.list.selector;
        selectors[7] = ArchivoHandler.cancelListing.selector;
        selectors[8] = ArchivoHandler.buyOnMarket.selector;
        selectors[9] = ArchivoHandler.moveOutside.selector;
        selectors[10] = ArchivoHandler.claim.selector;
        selectors[11] = ArchivoHandler.tryWhatMustFail.selector;
        selectors[12] = ArchivoHandler.setPaused.selector;
        selectors[13] = ArchivoHandler.changeTreasury.selector;
        selectors[14] = ArchivoHandler.letTimePass.selector;
        selectors[15] = ArchivoHandler.waitForTheLastDropToOpen.selector;
        selectors[16] = ArchivoHandler.takeApprovalBackAndGiveItAgain.selector;
        selectors[17] = ArchivoHandler.offerUnderTheApprovalOfOneNft.selector;
        selectors[18] = ArchivoHandler.placeBid.selector;
        selectors[19] = ArchivoHandler.withdrawBid.selector;
        selectors[20] = ArchivoHandler.takeBid.selector;
        selectors[21] = ArchivoHandler.changeBrand.selector;
        selectors[22] = ArchivoHandler.proposeBrand.selector;
        selectors[23] = ArchivoHandler.acceptBrand.selector;
        targetSelector(FuzzSelector({addr: address(handler), selectors: selectors}));
        targetContract(address(handler));
    }

    /// @dev Everything that should work worked, and everything that should fail failed.
    function invariant_EveryOperationEndedAsTheBooksExpected() public view {
        if (handler.violationCount() != 0) revert(handler.violations(0));
    }

    /// @dev No contract holds money or NFTs, and every unit of money is where the books say: each wallet has what
    /// it must have, and each treasury and each account of the brand has what came in while it was the one in
    /// force.
    function invariant_MoneyIsWhereTheBooksSay() public view {
        assertEq(usdt.balanceOf(address(prenda)), 0);
        assertEq(usdt.balanceOf(address(venta)), 0);
        assertEq(usdt.balanceOf(address(mercado)), 0);
        assertEq(prenda.balanceOf(address(venta)), 0);
        assertEq(prenda.balanceOf(address(mercado)), 0);
        assertEq(prenda.balanceOf(address(otherMarket)), 0);

        assertEq(usdt.balanceOf(treasury), handler.treasuryIncomeOf(treasury));
        assertEq(usdt.balanceOf(secondTreasury), handler.treasuryIncomeOf(secondTreasury));
        assertEq(usdt.balanceOf(treasury) + usdt.balanceOf(secondTreasury), handler.treasuryIncome());
        assertEq(usdt.balanceOf(brand), handler.brandIncomeOf(brand));
        assertEq(usdt.balanceOf(secondBrand), handler.brandIncomeOf(secondBrand));
        assertEq(usdt.balanceOf(brand) + usdt.balanceOf(secondBrand), handler.brandIncome());
        uint256 heldByWallets;
        for (uint256 i = 0; i < handler.actorCount(); i++) {
            address actor = handler.actors(i);
            assertEq(usdt.balanceOf(actor), handler.expectedBalance(actor));
            heldByWallets += usdt.balanceOf(actor);
        }
        assertEq(usdt.totalSupply(), handler.treasuryIncome() + handler.brandIncome() + heldByWallets);
    }

    /// @dev Every garment ever put on sale: its drop, who holds its NFT, whether it was sold, how often it changed
    /// hands, its approval, how often that approval was taken back from the market and its offer on the market.
    function invariant_EveryGarmentMatchesTheBooks() public view {
        uint256 count = handler.itemCount();
        uint256 alive;
        for (uint256 tokenId = 1; tokenId <= count; tokenId++) {
            ArchivoHandler.ItemBook memory item = handler.itemBook(tokenId);
            (uint32 dropId, uint80 price, bool sold, bytes32 contentHash) = venta.itemOf(tokenId);
            assertEq(dropId, item.dropId);
            assertEq(price, item.price);
            assertEq(sold, item.sold);
            assertEq(contentHash, handler.fingerprint(tokenId, item.dropId));
            assertEq(prenda.isTokenIdUsed(tokenId), item.sold);
            assertEq(prenda.transferCountOf(tokenId), item.moves);
            assertEq(prenda.tokenApprovalsRevoked(tokenId, address(mercado)), handler.revokedForNftBook(tokenId));

            if (item.sold && !item.burned) {
                alive += 1;
                assertEq(prenda.ownerOf(tokenId), item.holder);
                assertEq(prenda.contentHashOf(tokenId), contentHash);
                assertEq(prenda.getApproved(tokenId), item.approved);
                (uint48 freeUntil, , ) = prenda.storageTermsOf(tokenId);
                assertEq(freeUntil, item.freeUntil);
            } else {
                assertEq(item.approved, address(0));
                try prenda.ownerOf(tokenId) returns (address) {
                    revert("an NFT that was not sold, or was burned, has a holder");
                } catch {}
            }

            ArchivoHandler.ListingBook memory listing = handler.listingBook(tokenId);
            Mercado.Listing memory recorded = mercado.listingOf(tokenId);
            assertEq(recorded.seller, listing.exists ? listing.seller : address(0));
            assertEq(recorded.price, listing.price);
            assertEq(recorded.expiresAt, listing.expiresAt);
            assertEq(recorded.transferCount, listing.moves);
            assertEq(recorded.approvalsForAllRevoked, listing.revokedForAll);
            assertEq(recorded.tokenApprovalsRevoked, listing.revokedForNft);
            // What the market answers about the offer is what the books say, the pause aside.
            assertEq(mercado.isListingLive(tokenId), handler.listingLiveBook(tokenId));
        }
        assertEq(alive, handler.liveCount());

        uint256 held;
        for (uint256 i = 0; i < handler.actorCount(); i++) {
            held += prenda.balanceOf(handler.actors(i));
        }
        assertEq(held, alive);
    }

    /// @dev Every bid ever made, by every wallet, for every design that ever got one: the market records exactly
    /// what the books say, and nothing for a bid that was withdrawn or taken. The list of each design
    /// holds exactly the bids the books have for it, each one once, and says of each whether its bidder has the
    /// price and approved the market for it.
    function invariant_EveryBidMatchesTheBooks() public view {
        for (uint256 i = 0; i < handler.bidDesignCount(); i++) {
            bytes32 design = handler.bidDesigns(i);
            uint256 inTheBooks;
            for (uint256 j = 0; j < handler.actorCount(); j++) {
                address actor = handler.actors(j);
                ArchivoHandler.BidBook memory book = handler.bidBook(design, actor);
                Mercado.Bid memory recorded = mercado.bidOf(design, actor);
                assertEq(recorded.price, book.price);
                assertEq(recorded.expiresAt, book.expiresAt);
                assertEq(recorded.maxStorageFee, book.maxStorageFee);
                assertEq(recorded.firstTokenId, book.firstTokenId);
                assertEq(recorded.lastTokenId, book.lastTokenId);
                assertEq(recorded.price != 0, book.exists);
                if (book.exists) inTheBooks += 1;
            }

            assertEq(mercado.bidCountOf(design), inTheBooks);
            Mercado.ListedBid[] memory listed = mercado.bidsOf(design, 0, type(uint256).max);
            assertEq(listed.length, inTheBooks);
            for (uint256 j = 0; j < listed.length; j++) {
                ArchivoHandler.BidBook memory book = handler.bidBook(design, listed[j].bidder);
                assertTrue(book.exists);
                assertEq(listed[j].price, book.price);
                assertEq(listed[j].expiresAt, book.expiresAt);
                assertEq(listed[j].maxStorageFee, book.maxStorageFee);
                assertEq(listed[j].firstTokenId, book.firstTokenId);
                assertEq(listed[j].lastTokenId, book.lastTokenId);
                assertEq(
                    listed[j].funded,
                    usdt.balanceOf(listed[j].bidder) >= book.price &&
                        usdt.allowance(listed[j].bidder, address(mercado)) >= book.price
                );
                // Each wallet is in the list once.
                for (uint256 k = 0; k < j; k++) {
                    assertTrue(listed[k].bidder != listed[j].bidder);
                }
            }
            // Read in pages, as the site would: the pages of one, two and three bids, put together, are the whole
            // list in the same order, and a page that starts past the end is empty.
            for (uint256 size = 1; size <= 3; size++) {
                uint256 at;
                for (uint256 start = 0; start <= listed.length; start += size) {
                    Mercado.ListedBid[] memory page = mercado.bidsOf(design, start, size);
                    assertEq(page.length, start + size <= listed.length ? size : listed.length - start);
                    for (uint256 k = 0; k < page.length; k++) {
                        assertEq(page[k].bidder, listed[at].bidder);
                        assertEq(page[k].funded, listed[at].funded);
                        at++;
                    }
                }
                assertEq(at, listed.length);
            }
            assertEq(mercado.bidsOf(design, listed.length + 1, 3).length, 0);
        }
    }

    /// @dev What the books kept on the side instead of reading it from the contracts: drops closed, approvals for
    /// the market, approvals for all taken back, the pause, the treasury in force and the account of the brand.
    function invariant_SwitchesAndApprovalsMatchTheBooks() public view {
        assertEq(prenda.paused(), handler.pausedBook());
        assertEq(prenda.treasury(), handler.treasuryBook());
        assertEq(mercado.royaltyRecipient(), handler.brandBook());
        assertEq(mercado.pendingRoyaltyRecipient(), handler.pendingBrandBook());
        assertEq(venta.dropCount(), handler.dropCount());
        for (uint32 dropId = 1; dropId <= handler.dropCount(); dropId++) {
            assertEq(venta.dropOf(dropId).closed, handler.dropBook(dropId).closed);
        }
        for (uint256 i = 0; i < handler.actorCount(); i++) {
            address actor = handler.actors(i);
            assertEq(prenda.isApprovedForAll(actor, address(mercado)), handler.approvesMarket(actor));
            assertEq(prenda.approvalsForAllRevoked(actor, address(mercado)), handler.revokedForAllBook(actor));
        }
    }

    /**
     * @dev The same handler driven by fixed pseudo-random sequences, so that every run is the same and the tests
     * can check that every kind of operation really happened. There are several short walks instead of a long
     * one: a failing walk prints every call it made, and a long one runs out of memory before it can report.
     */
    function test_FixedRandomWalkA() public {
        _walk("archivo a");
    }

    function test_FixedRandomWalkB() public {
        _walk("archivo b");
    }

    function test_FixedRandomWalkC() public {
        _walk("archivo c");
    }

    function test_FixedRandomWalkD() public {
        _walk("archivo d");
    }

    function test_FixedRandomWalkE() public {
        _walk("archivo e");
    }

    /// @dev For {ArchivoHandler-takeBid}: the last bid, taken by the holder of the garment, who approves the market
    /// first and states the price of the bid, from a bidder that has the money.
    uint256 internal constant TAKE_LAST_BID = 1 | (1 << 8) | (1 << 24) | (1 << 32);

    /// @dev For the last parameter of {ArchivoHandler-placeBid}: a bid that accepts the storage of any garment
    /// and only the number of the garment it was made for; and one that accepts any number and only garments
    /// whose storage is free for ever.
    uint80 internal constant ONLY_THAT_NUMBER = uint80(3) << 40;
    uint80 internal constant ONLY_FREE_STORAGE = 3;

    function _walk(string memory name) internal {
        uint256 steps = 800;
        for (uint256 i = 0; i < steps; i++) {
            uint256 r = uint256(keccak256(abi.encode(name, i)));
            uint256 a = uint256(keccak256(abi.encode(r, uint256(1))));
            uint256 b = uint256(keccak256(abi.encode(r, uint256(2))));
            uint256 c = uint256(keccak256(abi.encode(r, uint256(3))));
            uint256 kind = r % 100;

            if (kind < 7) {
                handler.createDrop(a, uint80(b), c % 2 == 0, uint32(a >> 96), uint80(b >> 96), uint80(c >> 96));
                // Half of the new drops are open right away, so that the purchases that follow find them on sale,
                // and a few are closed before they open.
                if (c % 16 < 8) handler.waitForTheLastDropToOpen();
                else if (c % 16 < 10) handler.closeDrop(0, b % 2 == 0);
            } else if (kind < 9) handler.closeDrop(a, b % 2 == 0);
            else if (kind < 12) {
                handler.createDropWithAUsedNumber(a, uint80(b), c % 2 == 0);
                if (c % 4 < 2) handler.waitForTheLastDropToOpen();
            } else if (kind < 15) handler.waitForTheLastDropToOpen();
            else if (kind < 36) {
                handler.buyFirstSale(a, b, c);
                // Now and then somebody bids for the design of a garment that was sold, and sometimes a holder
                // of a garment of that design takes the bid right away.
                if (c % 16 < 6) {
                    // The bid that will be tried with a bidder who has no money accepts any garment of the
                    // design, so that the money is the one thing missing; the others have whatever terms come out.
                    handler.placeBid(a >> 16, b >> 16, uint80(c >> 16), uint48(c >> 96), c % 16 == 2 ? 0 : uint80(a >> 128));
                    // With a garment of the design picked by `c`: a plain sale, one whose bidder has no money
                    // and one where the seller states a price that is not the one of the bid.
                    uint256 which = ((c >> 8) % 128) << 1;
                    if (c % 16 < 2) handler.takeBid(0, 0, TAKE_LAST_BID | which);
                    else if (c % 16 == 2) handler.takeBid(0, 0, (TAKE_LAST_BID | which) & ~(uint256(0xff) << 32));
                    else if (c % 16 == 3) handler.takeBid(0, 0, (TAKE_LAST_BID | which) & ~(uint256(0xff) << 24));
                    else {
                        // The bidder changes the bid: now it accepts only the garment it was made for (the numbers
                        // of the bid), or only garments whose storage is free for ever. Then a holder of a garment
                        // of the design tries to take it.
                        uint80 terms = c % 16 == 4 ? ONLY_THAT_NUMBER : ONLY_FREE_STORAGE;
                        handler.placeBid(a >> 16, b >> 16, uint80(c >> 16), uint48(c >> 96) | 1, terms);
                        handler.takeBid(0, 0, TAKE_LAST_BID | which);
                    }
                }
            }
            else if (kind < 39) handler.approveMarket(a, b % 5 != 0);
            else if (kind < 42) handler.approveMarketForOneNft(a, b);
            else if (kind < 52) {
                handler.list(a, uint80(b), uint48(c), c % 6 != 0, b >> 8);
                // Now and then somebody takes the offer that was just made, sometimes after the seller took the
                // approval for all back and gave it again.
                if (c % 8 < 3) handler.buyOnMarket(0, b >> 16, (c << 1) | 1);
                else if (c % 8 < 5) {
                    handler.takeApprovalBackAndGiveItAgain(0, 0);
                    handler.buyOnMarket(0, b >> 16, (c << 1) | 1);
                } else if (c % 8 == 5) {
                    // Somebody bids for the design of the garment just offered and its seller takes the bid with
                    // that very garment: the listing must be gone with the sale.
                    handler.placeBidForTheLastOffered(b >> 24, uint80(c >> 16), uint48(c >> 96) | 1, 0);
                    handler.takeBid(0, 0, TAKE_LAST_BID | (uint256(1) << 40));
                }
            } else if (kind < 56) {
                // An offer under the approval of one NFT only. Sometimes somebody takes it right away, and
                // sometimes the seller first takes that approval back and gives it again.
                handler.offerUnderTheApprovalOfOneNft(a, uint80(b), uint48(c));
                if (c % 8 < 4) handler.takeApprovalBackAndGiveItAgain(0, 1 + (c >> 8) % 2);
                if (c % 8 < 6) handler.buyOnMarket(0, b >> 16, (c << 1) | 1);
            } else if (kind < 58) handler.cancelListing(a, b % 3 != 0, c);
            else if (kind < 71) {
                handler.buyOnMarket(a, b, c);
                if (c % 16 < 3) handler.takeBid(a >> 8, b >> 8, c >> 8);
                else if (c % 16 == 3) handler.withdrawBid(a >> 8, b >> 8);
            }
            else if (kind < 76) {
                // The NFT moves outside the market and right away somebody tries to take the offer left behind.
                handler.moveOutside(a, b, c % 2 == 0);
                handler.buyOnMarket(a, b >> 16, (c << 1) | 1);
            } else if (kind < 79) {
                // The same with an approval taken back and given again.
                handler.takeApprovalBackAndGiveItAgain(a, b >> 32);
                handler.buyOnMarket(a, b >> 16, (c << 1) | 1);
            } else if (kind < 85) handler.claim(a);
            else if (kind < 88) handler.tryWhatMustFail(a, b, c);
            else if (kind < 90) handler.setPaused(a % 4 == 0);
            else if (kind < 92) {
                handler.changeTreasury(a);
                // The account of the brand hands over in one go, or proposes and leaves the proposal waiting
                // while sales go on, or the proposed account accepts.
                if (b % 4 == 0) handler.changeBrand(b >> 8);
                else if (b % 4 < 3) {
                    if (handler.pendingBrandBook() == address(0)) handler.proposeBrand((b >> 8) | 1);
                    else if ((b >> 8) % 8 == 0) handler.proposeBrand(0);
                    else handler.acceptBrand();
                }
            } else {
                handler.letTimePass(uint32(a), b % 5 == 0);
                // After the clock moved, and always after it moved a lot, somebody tries the last bid: it may have
                // run out, and a garment may now owe more storage than the bid accepts.
                if (b % 5 == 0 || c % 4 == 0) handler.takeBid(0, 0, TAKE_LAST_BID | (((c >> 8) % 128) << 1));
            }

            if (i % 100 == 0) _checkEverything();
        }
        _checkEverything();

        // Each walk must really have gone through every kind of operation, including the ones that must fail.
        assertGt(handler.dropCount(), 40);
        assertGt(handler.dropsClosedBeforeOpening(), 0);
        assertGt(handler.dropsClosedWhileOpen(), 3);
        assertGt(handler.garmentsRelisted(), 1);
        assertGt(handler.refusedRelistings(), 5);
        assertGt(handler.earlyPurchases(), 3);
        assertGt(handler.publicPurchases(), 10);
        assertGt(handler.refusedPurchases(), 50);
        assertGt(handler.purchasesRefusedForTheDrop(), 0);
        assertGt(handler.offersMade(), 15);
        assertGt(handler.resales(), 7);
        assertGt(handler.refusedResales(), 80);
        assertGt(handler.resalesUnderOneNftApproval(), 1);
        assertGt(handler.staleOffersRefused(), 3);
        assertGt(handler.offersRefusedForAllTakenBack(), 2);
        assertGt(handler.offersRefusedForNftTakenBack(), 3);
        assertGt(handler.nftApprovalsCleared(), 2);
        assertGt(handler.nftApprovalsReplaced(), 1);
        assertGt(handler.movesOutside(), 7);
        assertGt(handler.paidClaims(), 0);
        assertGt(handler.freeClaims(), 5);
        assertGt(handler.bidsPlaced(), 40);
        assertGt(handler.bidsWithdrawn(), 1);
        assertGt(handler.bidsTaken(), 8);
        assertGt(handler.bidsTakenOverAListing(), 1);
        assertGt(handler.bidsTakenBetweenGarmentsOfADesign(), 0);
        assertGt(handler.refusedBidTakes(), 40);
        assertGt(handler.bidTakesRefusedForTheSeller(), 15);
        assertGt(handler.bidTakesRefusedExpired(), 2);
        assertGt(handler.bidTakesRefusedForThePrice(), 1);
        assertGt(handler.bidTakesRefusedForTheNumber(), 2);
        assertGt(handler.bidTakesRefusedForTheStorage(), 3);
        assertGt(handler.bidTakesRefusedForTheMoney(), 1);
        assertGt(handler.bidsTakenBetweenDrops(), 0);
        assertGt(handler.bidsRefusedForThePriceInPlace(), 2);
        assertGt(handler.brandChanges(), 2);
        assertGt(handler.brandProposalsLeftWaiting(), 1);
        assertGt(handler.brandChangesAfterWaiting(), 0);
    }

    function _checkEverything() internal view {
        invariant_EveryOperationEndedAsTheBooksExpected();
        invariant_MoneyIsWhereTheBooksSay();
        invariant_EveryGarmentMatchesTheBooks();
        invariant_EveryBidMatchesTheBooks();
        invariant_SwitchesAndApprovalsMatchTheBooks();
    }
}
