// SPDX-License-Identifier: MIT
pragma solidity 0.8.38;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {EnumerableSet} from "@openzeppelin/contracts/utils/structs/EnumerableSet.sol";
import {Prenda} from "./Prenda.sol";

/**
 * @title Mercado
 * @notice Resale of the NFTs of Allka Archivo between users. There are two ways to agree on a price:
 *
 * - A listing. The holder of an NFT asks a price for it; whoever pays that price gets the NFT.
 * - A bid. Anyone offers a price for a design, that is, for any NFT created with the same fingerprint of data
 *   (see {Prenda-contentHashOf}); the holder of any NFT of that design can take the bid and sell at that price.
 *   The bidder also says which numbers of NFT the bid accepts and the most their storage may ever cost. A number
 *   is never used twice, so a bid for numbers that exist can never be taken with an NFT created later, whatever
 *   fingerprint and whatever storage rules that NFT is given.
 *
 * Either way the payment is split on the spot and goes straight from the buyer to the seller, to the brand and to
 * the treasury: this contract never holds money and never holds NFTs.
 *
 * The NFT stays in the wallet of its holder until it is sold. To sell, the holder first approves this contract in
 * {Prenda}; this contract can only move an NFT whose holder approved it, and it only does so when the holder gets
 * paid the price the holder agreed to. The money of a bidder stays in the bidder's wallet too: a bid is worth
 * something only while the bidder has the price and has approved this contract to take it.
 *
 * A listing stops being valid when its time runs out, when the NFT changes hands, when the seller takes back from
 * this contract the approval for all their NFTs, or when the seller takes back from it the approval of that NFT.
 * A listing that stopped being valid never comes back: the seller has to make a new one. A bid stops being valid
 * when its time runs out, when its bidder withdraws it, when it is taken (one bid buys one NFT) and when the list
 * of its design is full and a bid worth more takes its place.
 *
 * Anyone can read here, without any other service, what is on offer: whether the listing of an NFT can be taken
 * ({isListingLive}) and the bids made for a design ({bidsOf}). A design has at most {MAX_BIDS_PER_DESIGN} bids at a
 * time, so that list is always short: once it is full, a new bid takes the place of one that is worth less, and
 * this contract picks which (see {bid}).
 *
 * Nobody administers this contract. The shares of the brand and of the treasury are constants, so they can never
 * be raised. The treasury, the payment token and the pause are those of {Prenda}. The only thing that can change
 * here is the account that receives the share of the brand, and only that account can hand it over.
 */
contract Mercado {
    using SafeERC20 for IERC20;
    using EnumerableSet for EnumerableSet.AddressSet;

    /**
     * @notice A listing: an NFT on sale at a price.
     * @param seller Who made the listing. The zero address if there is none.
     * @param expiresAt Last moment at which the listing can be taken.
     * @param transferCount How many times the NFT had changed hands when the listing was made. If the NFT changes
     * hands again, the listing stops being valid, even if the NFT comes back to the seller.
     * @param price Price in payment token units, shares of the brand and of the treasury included.
     * @param approvalsForAllRevoked How many times the seller had taken back from this contract an approval for
     * all their NFTs when the listing was made. If the seller does it again, the listing stops being valid, even
     * if the approval is given again later.
     * @param tokenApprovalsRevoked The same for the approval of this one NFT.
     */
    struct Listing {
        address seller;
        uint48 expiresAt;
        uint32 transferCount;
        uint80 price;
        uint64 approvalsForAllRevoked;
        uint64 tokenApprovalsRevoked;
    }

    /**
     * @notice A bid: an offer to buy one NFT of a design, whichever it is among those the bidder accepts.
     * @param price What the bidder pays, in payment token units, shares of the brand and of the treasury
     * included. Zero if there is no bid.
     * @param expiresAt Last moment at which the bid can be taken.
     * @param maxStorageFee The most the storage of the NFT may ever cost: the bid accepts an NFT only if the
     * ceiling of its storage rules (see {Prenda-storageTermsOf}) is no higher than this. The fee an NFT owes at
     * any moment is never above its ceiling, so this is also the most the bidder can find owed on what they get.
     * @param firstTokenId Lowest number of NFT the bid accepts.
     * @param lastTokenId Highest number of NFT the bid accepts.
     */
    struct Bid {
        uint80 price;
        uint48 expiresAt;
        uint80 maxStorageFee;
        uint256 firstTokenId;
        uint256 lastTokenId;
    }

    /**
     * @notice A bid as {bidsOf} lists it: the bid, who made it and whether it has the money behind it.
     * @param bidder Who made the bid.
     * @param funded Whether, at the moment of the question, the bidder has the price and has approved this contract
     * to take it. Nobody else can take a bid that is not funded. Its own bidder can, with an NFT of their own, since
     * they pay most of the price to themselves. Funded does not mean that an NFT exists that the bid accepts.
     */
    struct ListedBid {
        address bidder;
        uint80 price;
        uint48 expiresAt;
        uint80 maxStorageFee;
        uint256 firstTokenId;
        uint256 lastTokenId;
        bool funded;
    }

    /// @notice Share of every sale that goes to the treasury, in hundredths of a percent: 200 is 2%.
    uint256 public constant FEE_BPS = 200;

    /// @notice Share of every sale that goes to the brand, in hundredths of a percent: 300 is 3%.
    uint256 public constant ROYALTY_BPS = 300;

    uint256 private constant BPS_DENOMINATOR = 10_000;

    /// @notice Longest time a listing can stay open. Old listings must not stay around for ever.
    uint256 public constant MAX_LISTING_DURATION = 30 days;

    /// @notice Longest time a bid can stay open.
    uint256 public constant MAX_BID_DURATION = 30 days;

    /**
     * @notice The most bids a design can have at the same time. Nobody has to walk a long list to know what is
     * offered for a design, and filling the list with bids that are worth nothing keeps nobody out: a new bid with
     * its money behind it takes the place of one of them.
     */
    uint256 public constant MAX_BIDS_PER_DESIGN = 100;

    /// @notice The NFT contract. Its treasury receives the share of the treasury.
    Prenda public immutable prenda;

    /// @notice Token in which sales are paid. The same one {Prenda} uses for the storage fee.
    IERC20 public immutable paymentToken;

    /// @notice Lowest price a listing or a bid can have.
    uint80 public immutable minPrice;

    /// @notice Account of the brand. It receives {ROYALTY_BPS} of every sale.
    address public royaltyRecipient;

    /// @notice Account proposed to receive the share of the brand. It does only when it accepts.
    address public pendingRoyaltyRecipient;

    mapping(uint256 tokenId => Listing) private _listings;
    mapping(bytes32 design => mapping(address bidder => Bid)) private _bids;

    /// @dev The accounts that have a bid for each design, so that the bids of a design can be read from here.
    mapping(bytes32 design => EnumerableSet.AddressSet) private _bidders;

    event Listed(uint256 indexed tokenId, address indexed seller, uint80 price, uint48 expiresAt);
    event ListingCancelled(uint256 indexed tokenId, address indexed seller);

    /// @notice `bidder` offers `price` for one NFT of `design` whose number is between `firstTokenId` and
    /// `lastTokenId` and whose storage can never cost more than `maxStorageFee`.
    event BidPlaced(
        bytes32 indexed design,
        address indexed bidder,
        uint80 price,
        uint48 expiresAt,
        uint80 maxStorageFee,
        uint256 firstTokenId,
        uint256 lastTokenId
    );

    /// @notice `bidder` withdrew their bid for `design`.
    event BidCancelled(bytes32 indexed design, address indexed bidder);

    /// @notice The bid of `bidder` for `design` is gone: the list of the design was full and the bid of
    /// `newBidder`, placed in the same transaction, took its place.
    event BidReplaced(bytes32 indexed design, address indexed bidder, address indexed newBidder);

    /**
     * @notice `buyer` paid `price`: `royalty` went to the brand, `fee` to the treasury and the rest to `seller`.
     * `bidTaken` is true when the seller took the bid of the buyer, false when the buyer took a listing.
     */
    event Sold(
        uint256 indexed tokenId,
        address indexed seller,
        address indexed buyer,
        uint80 price,
        uint256 royalty,
        uint256 fee,
        bool bidTaken
    );

    event RoyaltyRecipientProposed(address indexed proposedRecipient);
    event RoyaltyRecipientChanged(address indexed previousRecipient, address indexed newRecipient);

    error MinimumPriceTooLow(uint80 minPrice);
    error InvalidRoyaltyRecipient(address account);
    error NotRoyaltyRecipient(address caller);
    error NotPendingRoyaltyRecipient(address caller);
    error NotHolder(uint256 tokenId, address caller);
    error MarketNotApproved(uint256 tokenId);
    error PriceBelowMinimum(uint80 price, uint80 minimumAllowed);
    error InvalidExpiry(uint48 expiresAt, uint256 latestAllowed);
    error NotListed(uint256 tokenId);
    error NotSeller(uint256 tokenId, address caller);
    error ListingExpired(uint256 tokenId, uint48 expiresAt);
    error PriceNotAsExpected(uint256 tokenId, uint80 price, uint256 expectedPrice);
    error ListingNoLongerValid(uint256 tokenId);
    error EmptyDesign();
    error NoBid(bytes32 design, address bidder);
    error BidExpired(bytes32 design, address bidder, uint48 expiresAt);
    error InvalidTokenRange(uint256 firstTokenId, uint256 lastTokenId);
    error TokenOutsideBid(uint256 tokenId, uint256 firstTokenId, uint256 lastTokenId);
    error StorageCeilingAboveBid(uint256 tokenId, uint256 storageCeiling, uint80 maxStorageFee);
    error BidNotAsExpected(bytes32 design, uint80 currentPrice, uint80 expectedPrice);
    error BidNotFunded(bytes32 design, address bidder);
    error BidListFull(bytes32 design, uint80 lowestPrice);

    /**
     * @param prenda_ The NFT contract.
     * @param minPrice_ Lowest price a listing or a bid can have. High enough for no share to round down to zero.
     * @param royaltyRecipient_ Account of the brand, which receives {ROYALTY_BPS} of every sale.
     */
    constructor(Prenda prenda_, uint80 minPrice_, address royaltyRecipient_) {
        // The share of the treasury is the smaller one: if it does not round to zero, neither does the brand's.
        if (uint256(minPrice_) * FEE_BPS < BPS_DENOMINATOR) revert MinimumPriceTooLow(minPrice_);
        IERC20 paymentToken_ = prenda_.paymentToken();
        if (
            royaltyRecipient_ == address(0) ||
            royaltyRecipient_ == address(this) ||
            royaltyRecipient_ == address(prenda_) ||
            royaltyRecipient_ == address(paymentToken_)
        ) revert InvalidRoyaltyRecipient(royaltyRecipient_);
        prenda = prenda_;
        paymentToken = paymentToken_;
        minPrice = minPrice_;
        royaltyRecipient = royaltyRecipient_;
        emit RoyaltyRecipientChanged(address(0), royaltyRecipient_);
    }

    // ------------------------------------------------------------------------------------------------------------
    // Listings: the holder asks a price
    // ------------------------------------------------------------------------------------------------------------

    /**
     * @notice Puts an NFT on sale, or changes the listing of an NFT already on sale. Only its holder can do it,
     * and only after approving this contract in {Prenda}. A new listing replaces any previous one for the same NFT.
     * @param tokenId The NFT.
     * @param price What the buyer pays, in payment token units. The seller receives it minus the 3% of the brand
     * and the 2% of the treasury.
     * @param expiresAt Last moment at which the listing can be taken. In the future, no later than
     * {MAX_LISTING_DURATION} from now.
     */
    function list(uint256 tokenId, uint80 price, uint48 expiresAt) external {
        address seller = msg.sender;
        if (prenda.ownerOf(tokenId) != seller) revert NotHolder(tokenId, seller);
        if (!_isApproved(seller, tokenId)) revert MarketNotApproved(tokenId);
        if (price < minPrice) revert PriceBelowMinimum(price, minPrice);
        uint256 latestAllowed = block.timestamp + MAX_LISTING_DURATION;
        if (expiresAt <= block.timestamp || expiresAt > latestAllowed) revert InvalidExpiry(expiresAt, latestAllowed);

        _listings[tokenId] = Listing({
            seller: seller,
            expiresAt: expiresAt,
            transferCount: prenda.transferCountOf(tokenId),
            price: price,
            approvalsForAllRevoked: prenda.approvalsForAllRevoked(seller, address(this)),
            tokenApprovalsRevoked: prenda.tokenApprovalsRevoked(tokenId, address(this))
        });
        emit Listed(tokenId, seller, price, expiresAt);
    }

    /// @notice Withdraws a listing. Only whoever made it can do it, at any time.
    function cancel(uint256 tokenId) external {
        address seller = _listings[tokenId].seller;
        if (seller == address(0)) revert NotListed(tokenId);
        if (seller != msg.sender) revert NotSeller(tokenId, msg.sender);

        delete _listings[tokenId];
        emit ListingCancelled(tokenId, seller);
    }

    /**
     * @notice Buys an NFT that is on sale. The caller must have approved this contract to take the price in
     * payment token. The price goes from the caller to the seller, minus the shares of the brand and of the
     * treasury, which go to each of them.
     * @param tokenId The NFT.
     * @param expectedPrice The price the buyer saw. The purchase fails if the seller changed it.
     */
    function buy(uint256 tokenId, uint256 expectedPrice) external {
        Listing memory listing = _listings[tokenId];
        if (listing.seller == address(0)) revert NotListed(tokenId);
        if (block.timestamp > listing.expiresAt) revert ListingExpired(tokenId, listing.expiresAt);
        if (listing.price != expectedPrice) revert PriceNotAsExpected(tokenId, listing.price, expectedPrice);
        // The listing is only good if the NFT is still in the hands it was in when the listing was made, and the
        // seller has not taken back from this contract, since then, the approval for all or the one of this NFT.
        if (
            prenda.transferCountOf(tokenId) != listing.transferCount ||
            prenda.ownerOf(tokenId) != listing.seller ||
            prenda.approvalsForAllRevoked(listing.seller, address(this)) != listing.approvalsForAllRevoked ||
            prenda.tokenApprovalsRevoked(tokenId, address(this)) != listing.tokenApprovalsRevoked
        ) revert ListingNoLongerValid(tokenId);

        delete _listings[tokenId];
        _settle(tokenId, listing.seller, msg.sender, listing.price, false);
    }

    // ------------------------------------------------------------------------------------------------------------
    // Bids: a buyer offers a price for a design
    // ------------------------------------------------------------------------------------------------------------

    /**
     * @notice Offers a price for one NFT of a design, or changes the caller's bid for that design. Each account
     * has at most one bid for each design. No money moves: the price is taken from the caller only if a holder
     * takes the bid, so the bid is worth something only while the caller has the price and has approved this
     * contract to take it.
     *
     * A design has at most {MAX_BIDS_PER_DESIGN} bids. A caller who is already in the list changes their bid in
     * place. When the list is full, a caller who is not in it needs the price and the approval at that moment, and
     * takes the place of a bid this contract picks, never one the caller picks: one that cannot be taken, because
     * its time ran out or because its bidder does not have the price and the approval right then, if there is any;
     * otherwise the lowest one (of several at the same price, the one at the earliest place in the list; places
     * change as bids leave, so it is not always the oldest), and only if the caller offers more. A bid without its
     * money keeps its place only while the list has room.
     *
     * Known limits (independent review, 06/12/2026). "Can be taken" here means only that the time of the bid has not
     * run out and that its bidder has the price and the approval at that moment. This contract cannot tell whether an
     * NFT that exists fits the numbers and the storage limit of a bid, and it does not hold the money. So bids with
     * money behind them that nobody can fill can hold the places of a full list, the same money for every design,
     * and money borrowed within one transaction can push out the lowest bids of a full list. Nobody loses money
     * that way: bids lose their place.
     * @param design Fingerprint of the data of the NFTs the caller wants, as {Prenda-contentHashOf} gives it.
     * @param price What the caller pays, in payment token units. The seller receives it minus the 3% of the brand
     * and the 2% of the treasury.
     * @param expiresAt Last moment at which the bid can be taken. In the future, no later than {MAX_BID_DURATION}
     * from now.
     * @param maxStorageFee The most the storage of the NFT may ever cost: the ceiling of its storage rules. Zero
     * to get only an NFT whose storage is free for ever.
     * @param firstTokenId Lowest number of NFT the caller accepts.
     * @param lastTokenId Highest number of NFT the caller accepts. With the numbers of NFTs that already exist,
     * the bid can never be taken with one created later.
     * @param currentPrice The price of the bid the caller has for this design, as the caller saw it; zero for none.
     * The call fails if it is another. A change sent while the bid in place is being taken would otherwise become
     * a second bid, and buy a second NFT.
     */
    function bid(
        bytes32 design,
        uint80 price,
        uint48 expiresAt,
        uint80 maxStorageFee,
        uint256 firstTokenId,
        uint256 lastTokenId,
        uint80 currentPrice
    ) external {
        if (design == bytes32(0)) revert EmptyDesign();
        if (price < minPrice) revert PriceBelowMinimum(price, minPrice);
        uint256 latestAllowed = block.timestamp + MAX_BID_DURATION;
        if (expiresAt <= block.timestamp || expiresAt > latestAllowed) revert InvalidExpiry(expiresAt, latestAllowed);
        if (firstTokenId > lastTokenId) revert InvalidTokenRange(firstTokenId, lastTokenId);
        uint80 priceInPlace = _bids[design][msg.sender].price;
        if (priceInPlace != currentPrice) revert BidNotAsExpected(design, priceInPlace, currentPrice);

        // A bid always has a price, so a caller without one is a caller who is not in the list of the design.
        EnumerableSet.AddressSet storage bidders = _bidders[design];
        if (priceInPlace == 0 && bidders.length() >= MAX_BIDS_PER_DESIGN) _makeRoom(design, price);

        _bids[design][msg.sender] = Bid({
            price: price,
            expiresAt: expiresAt,
            maxStorageFee: maxStorageFee,
            firstTokenId: firstTokenId,
            lastTokenId: lastTokenId
        });
        bidders.add(msg.sender);
        emit BidPlaced(design, msg.sender, price, expiresAt, maxStorageFee, firstTokenId, lastTokenId);
    }

    /// @notice Withdraws the caller's bid for a design, at any time.
    function cancelBid(bytes32 design) external {
        if (_bids[design][msg.sender].price == 0) revert NoBid(design, msg.sender);

        _removeBid(design, msg.sender);
        emit BidCancelled(design, msg.sender);
    }

    /**
     * @notice Sells an NFT to a bidder at the price of their bid. Only the holder of the NFT can do it, and only
     * after approving this contract in {Prenda}. The price goes from the bidder to the caller, minus the shares of
     * the brand and of the treasury, which go to each of them. The bid is used up, and so is the listing the
     * caller had for this NFT, if any.
     * @param tokenId The NFT the caller sells. The bid taken is the one `bidder` has for the design of this NFT,
     * and it must accept this NFT: its number and the ceiling of its storage rules.
     * @param bidder Who made the bid.
     * @param expectedPrice The price of the bid as the caller saw it. The sale fails if the bidder changed it.
     */
    function acceptBid(uint256 tokenId, address bidder, uint256 expectedPrice) external {
        address seller = msg.sender;
        if (prenda.ownerOf(tokenId) != seller) revert NotHolder(tokenId, seller);
        if (!_isApproved(seller, tokenId)) revert MarketNotApproved(tokenId);

        bytes32 design = prenda.contentHashOf(tokenId);
        Bid memory taken = _bids[design][bidder];
        if (taken.price == 0) revert NoBid(design, bidder);
        if (block.timestamp > taken.expiresAt) revert BidExpired(design, bidder, taken.expiresAt);
        if (taken.price != expectedPrice) revert PriceNotAsExpected(tokenId, taken.price, expectedPrice);
        if (tokenId < taken.firstTokenId || tokenId > taken.lastTokenId) {
            revert TokenOutsideBid(tokenId, taken.firstTokenId, taken.lastTokenId);
        }
        (, , uint80 storageCeiling) = prenda.storageTermsOf(tokenId);
        if (storageCeiling > taken.maxStorageFee) {
            revert StorageCeilingAboveBid(tokenId, storageCeiling, taken.maxStorageFee);
        }

        _removeBid(design, bidder);
        delete _listings[tokenId];
        _settle(tokenId, seller, bidder, taken.price, true);
    }

    // ------------------------------------------------------------------------------------------------------------
    // The account of the brand
    // ------------------------------------------------------------------------------------------------------------

    /**
     * @notice Proposes a new account to receive the share of the brand. Only the account that receives it now can
     * do it. Nothing changes until the proposed account accepts with {acceptRoyaltyRecipient}, so an address that
     * nobody controls can never be left receiving the money. Proposing the zero address withdraws a proposal.
     */
    function proposeRoyaltyRecipient(address newRecipient) external {
        if (msg.sender != royaltyRecipient) revert NotRoyaltyRecipient(msg.sender);
        if (
            newRecipient == address(this) ||
            newRecipient == address(prenda) ||
            newRecipient == address(paymentToken)
        ) revert InvalidRoyaltyRecipient(newRecipient);
        pendingRoyaltyRecipient = newRecipient;
        emit RoyaltyRecipientProposed(newRecipient);
    }

    /// @notice Starts receiving the share of the brand. Only the account that was proposed can call it.
    function acceptRoyaltyRecipient() external {
        address caller = msg.sender;
        if (caller != pendingRoyaltyRecipient) revert NotPendingRoyaltyRecipient(caller);

        delete pendingRoyaltyRecipient;
        emit RoyaltyRecipientChanged(royaltyRecipient, caller);
        royaltyRecipient = caller;
    }

    // ------------------------------------------------------------------------------------------------------------
    // Views
    // ------------------------------------------------------------------------------------------------------------

    /**
     * @notice The listing recorded for an NFT. All zero if there is none. It may no longer be valid: {isListingLive}
     * says whether it can be taken.
     */
    function listingOf(uint256 tokenId) external view returns (Listing memory) {
        return _listings[tokenId];
    }

    /**
     * @notice Whether the listing of an NFT can be taken right now by a buyer who has the price: there is one, its
     * time has not run out, the NFT is still in the hands of the seller with the approval the listing was made
     * with, and this contract may still move it. It does not look at the pause of {Prenda}, which stops every
     * sale while it lasts and leaves the listings as they are.
     */
    function isListingLive(uint256 tokenId) external view returns (bool) {
        Listing memory listing = _listings[tokenId];
        if (listing.seller == address(0) || block.timestamp > listing.expiresAt) return false;
        if (
            prenda.transferCountOf(tokenId) != listing.transferCount ||
            prenda.approvalsForAllRevoked(listing.seller, address(this)) != listing.approvalsForAllRevoked ||
            prenda.tokenApprovalsRevoked(tokenId, address(this)) != listing.tokenApprovalsRevoked
        ) return false;
        // The NFT of a garment that was claimed does not exist any more: asking who holds it fails.
        try prenda.ownerOf(tokenId) returns (address holder) {
            return holder == listing.seller && _isApproved(holder, tokenId);
        } catch {
            return false;
        }
    }

    /**
     * @notice The bid `bidder` has for a design. All zero if there is none. It may have expired, and it says
     * nothing about whether the bidder has the price and has approved this contract to take it: see {acceptBid}.
     */
    function bidOf(bytes32 design, address bidder) external view returns (Bid memory) {
        return _bids[design][bidder];
    }

    /// @notice How many accounts have a bid for a design, counting the bids whose time ran out and were not
    /// withdrawn. Never more than {MAX_BIDS_PER_DESIGN}.
    function bidCountOf(bytes32 design) external view returns (uint256) {
        return _bidders[design].length();
    }

    /**
     * @notice A page of the bids made for a design, in no particular order: up to `count` of them, from position
     * `start` of the list. The list holds every bid that was not withdrawn, taken or replaced, so some may have
     * expired: compare `expiresAt` with the present. The order of the list can change whenever a bid leaves it.
     * @param start Position of the first bid of the page. Past the end of the list, the page is empty.
     * @param count The most bids the page can have. {MAX_BIDS_PER_DESIGN} gives the whole list.
     */
    function bidsOf(bytes32 design, uint256 start, uint256 count) external view returns (ListedBid[] memory page) {
        uint256 end = count > type(uint256).max - start ? type(uint256).max : start + count;
        address[] memory bidders = _bidders[design].values(start, end);
        page = new ListedBid[](bidders.length);
        for (uint256 i = 0; i < bidders.length; i++) {
            address bidder = bidders[i];
            Bid memory placed = _bids[design][bidder];
            page[i] = ListedBid({
                bidder: bidder,
                price: placed.price,
                expiresAt: placed.expiresAt,
                maxStorageFee: placed.maxStorageFee,
                firstTokenId: placed.firstTokenId,
                lastTokenId: placed.lastTokenId,
                funded: _isFunded(bidder, placed.price)
            });
        }
    }

    // ------------------------------------------------------------------------------------------------------------
    // Internal
    // ------------------------------------------------------------------------------------------------------------

    /// @dev Whether `account` has `amount` of payment token and has approved this contract to take that much.
    function _isFunded(address account, uint256 amount) private view returns (bool) {
        return paymentToken.balanceOf(account) >= amount && paymentToken.allowance(account, address(this)) >= amount;
    }

    /**
     * @dev Makes room in the full list of a design for a bid of `price` by the caller, who is not in it. Which bid
     * gives way is decided here and never by the caller, so that nobody can push out a bid of their choosing: the
     * first one found that cannot be taken, because its time ran out or because its bidder does not have the price
     * and the approval right now; if every bid can be taken, the lowest one, and only for a higher price. Either
     * way the caller needs the price and the approval at this moment.
     */
    function _makeRoom(bytes32 design, uint80 price) private {
        if (!_isFunded(msg.sender, price)) revert BidNotFunded(design, msg.sender);

        EnumerableSet.AddressSet storage bidders = _bidders[design];
        uint256 count = bidders.length();
        address leaving;
        uint80 lowestPrice = type(uint80).max;
        for (uint256 i = 0; i < count; i++) {
            address bidder = bidders.at(i);
            Bid storage placed = _bids[design][bidder];
            uint80 placedPrice = placed.price;
            if (block.timestamp > placed.expiresAt || !_isFunded(bidder, placedPrice)) {
                // It cannot be taken: it gives way to any bid that can.
                leaving = bidder;
                lowestPrice = 0;
                break;
            }
            if (placedPrice < lowestPrice) {
                leaving = bidder;
                lowestPrice = placedPrice;
            }
        }
        if (price <= lowestPrice) revert BidListFull(design, lowestPrice);

        _removeBid(design, leaving);
        emit BidReplaced(design, leaving, msg.sender);
    }

    /// @dev Forgets a bid: the bid itself and its place in the list of its design.
    function _removeBid(bytes32 design, address bidder) private {
        delete _bids[design][bidder];
        _bidders[design].remove(bidder);
    }

    /// @dev Whether `holder` approved this contract to move the NFT, for all their NFTs or for this one.
    function _isApproved(address holder, uint256 tokenId) private view returns (bool) {
        return prenda.isApprovedForAll(holder, address(this)) || prenda.getApproved(tokenId) == address(this);
    }

    /**
     * @dev Pays a sale and hands over the NFT. Whatever recorded the agreement (the listing or the bid) must have
     * been deleted before calling this. Both shares round down, in favour of the seller.
     */
    function _settle(uint256 tokenId, address seller, address buyer, uint80 price, bool bidTaken) private {
        uint256 royalty = (uint256(price) * ROYALTY_BPS) / BPS_DENOMINATOR;
        uint256 fee = (uint256(price) * FEE_BPS) / BPS_DENOMINATOR;
        emit Sold(tokenId, seller, buyer, price, royalty, fee, bidTaken);

        // Money first, NFT second, all in this transaction: if anything fails, nothing happened.
        paymentToken.safeTransferFrom(buyer, seller, price - royalty - fee);
        paymentToken.safeTransferFrom(buyer, royaltyRecipient, royalty);
        paymentToken.safeTransferFrom(buyer, prenda.treasury(), fee);
        prenda.transferFrom(seller, buyer, tokenId);
    }
}
