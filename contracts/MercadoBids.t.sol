// SPDX-License-Identifier: MIT
pragma solidity 0.8.38;

import {Test} from "forge-std/Test.sol";
import {IERC20Errors, IERC721Errors} from "@openzeppelin/contracts/interfaces/draft-IERC6093.sol";
import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {SafeERC20} from "@openzeppelin/contracts/token/ERC20/utils/SafeERC20.sol";
import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {Mercado} from "./Mercado.sol";
import {Prenda} from "./Prenda.sol";
import {ReentrantBidderMock} from "./mocks/BuyerMocks.sol";
import {OpenMarketMock} from "./mocks/OpenMarketMock.sol";
import {OpenMinterMock} from "./mocks/OpenMinterMock.sol";
import {
    BlocklistTokenMock,
    CallbackTokenMock,
    FalseReturningTokenMock,
    ReceiverBlocklistTokenMock
} from "./mocks/PaymentTokenMocks.sol";
import {TestUSDT0} from "./mocks/TestUSDT0.sol";

/// @dev What the tests of bids and of the account of the brand share: the contracts, the wallets and the helpers.
abstract contract MercadoBidsSetup is Test {
    uint80 internal constant MIN_PRICE = 10 * 10 ** 6;
    /// @dev The longest a bid can last. The contract has it as a constant.
    uint48 internal constant MAX_DURATION = 30 days;
    uint80 internal constant PRICE = 100 * 10 ** 6;
    /// @dev Of a sale at PRICE: 3% to the brand, 2% to the treasury and the rest to the seller.
    uint256 internal constant ROYALTY = 3 * 10 ** 6;
    uint256 internal constant FEE = 2 * 10 ** 6;
    uint256 internal constant PROCEEDS = 95 * 10 ** 6;
    /// @dev Two garments of the design, a third one of the same design and one of another design.
    uint256 internal constant TOKEN = 1;
    uint256 internal constant TWIN = 2;
    uint256 internal constant OTHER = 3;
    bytes32 internal constant DESIGN = keccak256("black hoodie");
    bytes32 internal constant OTHER_DESIGN = keccak256("white tee");

    address internal admin = makeAddr("admin");
    address internal treasury = makeAddr("treasury");
    address internal brand = makeAddr("brand");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");
    address internal stranger = makeAddr("stranger");

    TestUSDT0 internal usdt;
    Prenda internal prenda;
    OpenMinterMock internal minter;
    Mercado internal mercado;

    uint256 internal start;

    function setUp() public virtual {
        usdt = new TestUSDT0();
        (prenda, minter, mercado) = _deployWith(usdt);
        start = block.timestamp;
    }

    function _deployWith(
        IERC20 paymentToken
    ) internal returns (Prenda newPrenda, OpenMinterMock newMinter, Mercado newMercado) {
        newPrenda = new Prenda("Allka Archivo", "ALLKA", paymentToken, treasury, admin, "https://example.test/nft/");
        newMinter = new OpenMinterMock(newPrenda);
        newMercado = new Mercado(newPrenda, MIN_PRICE, brand);
        vm.startPrank(admin);
        newPrenda.setMinter(address(newMinter), true);
        newPrenda.authorizeMarket(address(newMercado));
        vm.stopPrank();
    }

    /// @dev Stands for the first sale: `to` becomes the holder of an NFT of `design`, with no storage fee.
    function _sell(address to, uint256 tokenId, bytes32 design) internal {
        minter.mint(to, tokenId, Prenda.StorageTerms({freePeriod: 0, feePerPeriod: 0, maxFee: 0}), design);
    }

    function _approveMercado(address holder) internal {
        vm.prank(holder);
        prenda.setApprovalForAll(address(mercado), true);
    }

    /// @dev `holder` gets an NFT of the design and approves the market.
    function _sellAndApprove(address holder, uint256 tokenId) internal {
        _sell(holder, tokenId, DESIGN);
        _approveMercado(holder);
    }

    /// @dev Gives `account` exactly `amount` test USDT0 and approves the market for exactly that amount.
    function _fundAndApprove(address account, uint256 amount) internal {
        vm.startPrank(account);
        usdt.mint(amount);
        usdt.approve(address(mercado), amount);
        vm.stopPrank();
    }

    /// @dev `bidder` bids `price` for the design, for as long as allowed, for an NFT of any number whose storage
    /// is free for ever. If the bidder already has a bid for the design, this changes it.
    function _bid(address bidder, uint80 price) internal {
        uint80 inPlace = mercado.bidOf(DESIGN, bidder).price;
        vm.prank(bidder);
        mercado.bid(DESIGN, price, uint48(block.timestamp + MAX_DURATION), 0, 0, type(uint256).max, inPlace);
    }

    /// @dev `bidder` has the money, approved it, and bids `price` for the design.
    function _fundAndBid(address bidder, uint80 price) internal {
        _fundAndApprove(bidder, price);
        _bid(bidder, price);
    }

    function _assertBid(bytes32 design, address bidder, uint80 price, uint48 expiresAt, uint80 maxStorageFee) internal view {
        Mercado.Bid memory recorded = mercado.bidOf(design, bidder);
        assertEq(recorded.price, price);
        assertEq(recorded.expiresAt, expiresAt);
        assertEq(recorded.maxStorageFee, maxStorageFee);
    }

    function _assertNoBid(bytes32 design, address bidder) internal view {
        _assertBid(design, bidder, 0, 0, 0);
    }

    /// @dev Nothing of a sale happened: alice still holds the NFT, nobody was paid and bob's bid is still there.
    function _assertNothingHappened() internal view {
        assertEq(prenda.ownerOf(TOKEN), alice);
        assertEq(prenda.transferCountOf(TOKEN), 0);
        assertEq(usdt.balanceOf(alice), 0);
        assertEq(usdt.balanceOf(brand), 0);
        assertEq(usdt.balanceOf(treasury), 0);
        assertEq(usdt.balanceOf(address(mercado)), 0);
        assertEq(mercado.bidOf(DESIGN, bob).price, PRICE);
    }
}

contract MercadoBidsTest is MercadoBidsSetup {
    // ------------------------------------------------------------------------------------------------------------
    // Bidding for a design
    // ------------------------------------------------------------------------------------------------------------

    function test_BidRecordsTheOffer() public {
        uint48 expiresAt = uint48(start + 7 days);

        vm.expectEmit(address(mercado));
        emit Mercado.BidPlaced(DESIGN, bob, PRICE, expiresAt, 4 * 10 ** 6, 0, type(uint256).max);
        vm.prank(bob);
        mercado.bid(DESIGN, PRICE, expiresAt, 4 * 10 ** 6, 0, type(uint256).max, 0);

        _assertBid(DESIGN, bob, PRICE, expiresAt, 4 * 10 ** 6);
    }

    /// @dev A bid moves nothing and asks for nothing: the money stays with the bidder until a holder takes the bid.
    function test_BidNeedsNeitherTheMoneyNorAnApproval() public {
        assertEq(usdt.balanceOf(bob), 0);
        assertEq(usdt.allowance(bob, address(mercado)), 0);

        _bid(bob, PRICE);

        assertEq(mercado.bidOf(DESIGN, bob).price, PRICE);
        assertEq(usdt.balanceOf(address(mercado)), 0);
    }

    function test_BidDoesNotTakeTheMoneyOfABidderWhoHasIt() public {
        _fundAndBid(bob, PRICE);

        assertEq(usdt.balanceOf(bob), PRICE);
        assertEq(usdt.allowance(bob, address(mercado)), PRICE);
        assertEq(usdt.balanceOf(address(mercado)), 0);
    }

    function test_BidAgainChangesTheBid() public {
        _bid(bob, PRICE);

        uint48 expiresAt = uint48(start + 1 days);
        vm.expectEmit(address(mercado));
        emit Mercado.BidPlaced(DESIGN, bob, 2 * PRICE, expiresAt, 1, 0, type(uint256).max);
        vm.prank(bob);
        mercado.bid(DESIGN, 2 * PRICE, expiresAt, 1, 0, type(uint256).max, PRICE);

        _assertBid(DESIGN, bob, 2 * PRICE, expiresAt, 1);
    }

    function test_EachAccountHasItsOwnBidForEachDesign() public {
        _bid(bob, PRICE);
        _bid(carol, 2 * PRICE);
        vm.prank(bob);
        mercado.bid(OTHER_DESIGN, 3 * PRICE, uint48(start + 1 days), 0, 0, type(uint256).max, 0);

        assertEq(mercado.bidOf(DESIGN, bob).price, PRICE);
        assertEq(mercado.bidOf(DESIGN, carol).price, 2 * PRICE);
        assertEq(mercado.bidOf(OTHER_DESIGN, bob).price, 3 * PRICE);
        _assertNoBid(OTHER_DESIGN, carol);
    }

    /// @dev A bid can be made before any garment of the design was sold.
    function test_BidCanBeMadeForADesignNobodyHoldsYet() public {
        _bid(bob, PRICE);
        _sellAndApprove(alice, TOKEN);
        _fundAndApprove(bob, PRICE);

        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(prenda.ownerOf(TOKEN), bob);
    }

    function test_BidWorksWhileSalesArePaused() public {
        vm.prank(admin);
        prenda.pause();

        _bid(bob, PRICE);

        assertEq(mercado.bidOf(DESIGN, bob).price, PRICE);
    }

    function test_BidWorksAtTheMinimumPriceAndForTheShortestAndLongestTime() public {
        vm.startPrank(bob);
        mercado.bid(DESIGN, MIN_PRICE, uint48(start + 1), 0, 0, type(uint256).max, 0);
        _assertBid(DESIGN, bob, MIN_PRICE, uint48(start + 1), 0);
        mercado.bid(DESIGN, MIN_PRICE, uint48(start + MAX_DURATION), type(uint80).max, 0, type(uint256).max, MIN_PRICE);
        _assertBid(DESIGN, bob, MIN_PRICE, uint48(start + MAX_DURATION), type(uint80).max);
        vm.stopPrank();
    }

    function test_RevertWhen_BiddingForNoDesign() public {
        vm.prank(bob);
        vm.expectRevert(Mercado.EmptyDesign.selector);
        mercado.bid(bytes32(0), PRICE, uint48(start + 1 days), 0, 0, type(uint256).max, 0);
    }

    function test_RevertWhen_TheBidIsBelowTheMinimum() public {
        vm.startPrank(bob);
        vm.expectRevert(abi.encodeWithSelector(Mercado.PriceBelowMinimum.selector, MIN_PRICE - 1, MIN_PRICE));
        mercado.bid(DESIGN, MIN_PRICE - 1, uint48(start + 1 days), 0, 0, type(uint256).max, 0);
        vm.expectRevert(abi.encodeWithSelector(Mercado.PriceBelowMinimum.selector, uint80(0), MIN_PRICE));
        mercado.bid(DESIGN, 0, uint48(start + 1 days), 0, 0, type(uint256).max, 0);
        vm.stopPrank();

        _assertNoBid(DESIGN, bob);
    }

    function test_RevertWhen_TheBidEndsInThePastOrTooFarAhead() public {
        vm.warp(start + 100);
        uint256 latest = block.timestamp + MAX_DURATION;

        vm.startPrank(bob);
        vm.expectRevert(abi.encodeWithSelector(Mercado.InvalidExpiry.selector, uint48(block.timestamp), latest));
        mercado.bid(DESIGN, PRICE, uint48(block.timestamp), 0, 0, type(uint256).max, 0);
        vm.expectRevert(abi.encodeWithSelector(Mercado.InvalidExpiry.selector, uint48(block.timestamp - 1), latest));
        mercado.bid(DESIGN, PRICE, uint48(block.timestamp - 1), 0, 0, type(uint256).max, 0);
        vm.expectRevert(abi.encodeWithSelector(Mercado.InvalidExpiry.selector, uint48(latest + 1), latest));
        mercado.bid(DESIGN, PRICE, uint48(latest + 1), 0, 0, type(uint256).max, 0);
        vm.stopPrank();

        _assertNoBid(DESIGN, bob);
    }

    function test_RefusedBidLeavesThePreviousOneUntouched() public {
        uint48 expiresAt = uint48(start + 2 days);
        vm.startPrank(bob);
        mercado.bid(DESIGN, PRICE, expiresAt, 7, 0, type(uint256).max, 0);

        vm.expectRevert(abi.encodeWithSelector(Mercado.PriceBelowMinimum.selector, MIN_PRICE - 1, MIN_PRICE));
        mercado.bid(DESIGN, MIN_PRICE - 1, uint48(start + 1 days), 0, 0, type(uint256).max, 0);
        vm.stopPrank();

        _assertBid(DESIGN, bob, PRICE, expiresAt, 7);
    }

    // ------------------------------------------------------------------------------------------------------------
    // Changing a bid: the bidder names the price of the one in place
    // ------------------------------------------------------------------------------------------------------------

    function test_RevertWhen_AChangeNamesAPriceThatIsNotTheOneOfTheBidInPlace() public {
        _bid(bob, PRICE);

        vm.startPrank(bob);
        // No bid in place, as somebody would say who is making a first bid.
        vm.expectRevert(abi.encodeWithSelector(Mercado.BidNotAsExpected.selector, DESIGN, PRICE, uint80(0)));
        mercado.bid(DESIGN, 2 * PRICE, uint48(start + 1 days), 1, 0, type(uint256).max, 0);
        // A unit more and a unit less.
        vm.expectRevert(abi.encodeWithSelector(Mercado.BidNotAsExpected.selector, DESIGN, PRICE, PRICE + 1));
        mercado.bid(DESIGN, 2 * PRICE, uint48(start + 1 days), 1, 0, type(uint256).max, PRICE + 1);
        vm.expectRevert(abi.encodeWithSelector(Mercado.BidNotAsExpected.selector, DESIGN, PRICE, PRICE - 1));
        mercado.bid(DESIGN, 2 * PRICE, uint48(start + 1 days), 1, 0, type(uint256).max, PRICE - 1);
        // The new price itself.
        vm.expectRevert(abi.encodeWithSelector(Mercado.BidNotAsExpected.selector, DESIGN, PRICE, 2 * PRICE));
        mercado.bid(DESIGN, 2 * PRICE, uint48(start + 1 days), 1, 0, type(uint256).max, 2 * PRICE);
        vm.stopPrank();

        _assertBid(DESIGN, bob, PRICE, uint48(start + MAX_DURATION), 0);
        assertEq(mercado.bidCountOf(DESIGN), 1);
    }

    function test_RevertWhen_AFirstBidNamesABidInPlace() public {
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Mercado.BidNotAsExpected.selector, DESIGN, uint80(0), PRICE));
        mercado.bid(DESIGN, PRICE, uint48(start + 1 days), 0, 0, type(uint256).max, PRICE);

        _assertNoBid(DESIGN, bob);
        assertEq(mercado.bidCountOf(DESIGN), 0);
    }

    /// @dev The bid in place is the caller's own for that design: neither the bid of somebody else for it nor the
    /// caller's bid for another design counts.
    function test_RevertWhen_TheBidNamedIsOfAnotherAccountOrForAnotherDesign() public {
        _bid(carol, PRICE);
        vm.prank(bob);
        mercado.bid(OTHER_DESIGN, PRICE, uint48(start + 1 days), 0, 0, type(uint256).max, 0);

        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Mercado.BidNotAsExpected.selector, DESIGN, uint80(0), PRICE));
        mercado.bid(DESIGN, 2 * PRICE, uint48(start + 1 days), 0, 0, type(uint256).max, PRICE);

        _assertNoBid(DESIGN, bob);
        assertEq(mercado.bidOf(DESIGN, carol).price, PRICE);
        assertEq(mercado.bidOf(OTHER_DESIGN, bob).price, PRICE);
    }

    /// @dev A change can keep the price and move the rest: it names that same price.
    function test_BidCanChangeItsTermsAndKeepItsPrice() public {
        _bid(bob, PRICE);

        vm.prank(bob);
        mercado.bid(DESIGN, PRICE, uint48(start + 1 days), 7, 3, 9, PRICE);

        _assertBid(DESIGN, bob, PRICE, uint48(start + 1 days), 7);
        assertEq(mercado.bidOf(DESIGN, bob).firstTokenId, 3);
        assertEq(mercado.bidOf(DESIGN, bob).lastTokenId, 9);
        assertEq(mercado.bidCountOf(DESIGN), 1);
    }

    /// @dev Bob wants ONE garment. He has a bid of 100, money for two and a standing approval, and sends "raise it
    /// to 120". Alice's sale into the bid of 100 lands first. If the change did not name the bid it changes, it
    /// would be a second bid, and carol could sell bob a second garment for 120.
    function test_RevertWhen_ABidIsRaisedAfterTheOneInPlaceWasTaken() public {
        _sellAndApprove(alice, TOKEN);
        _sellAndApprove(carol, TWIN);
        vm.startPrank(bob);
        usdt.mint(220 * 10 ** 6);
        usdt.approve(address(mercado), type(uint256).max);
        vm.stopPrank();
        _bid(bob, PRICE);

        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);

        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Mercado.BidNotAsExpected.selector, DESIGN, uint80(0), PRICE));
        mercado.bid(DESIGN, 120 * 10 ** 6, uint48(start + 1 days), 0, 0, type(uint256).max, PRICE);

        // Bob holds one garment, kept the rest of his money and has no bid: carol has nothing to sell into.
        _assertNoBid(DESIGN, bob);
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NoBid.selector, DESIGN, bob));
        mercado.acceptBid(TWIN, bob, 120 * 10 ** 6);
        assertEq(prenda.balanceOf(bob), 1);
        assertEq(usdt.balanceOf(bob), 120 * 10 ** 6);
    }

    /// @dev The same after a withdrawal: a change sent before the withdrawal landed does not bring the bid back.
    function test_RevertWhen_ABidIsChangedAfterItWasWithdrawn() public {
        _bid(bob, PRICE);
        vm.prank(bob);
        mercado.cancelBid(DESIGN);

        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Mercado.BidNotAsExpected.selector, DESIGN, uint80(0), PRICE));
        mercado.bid(DESIGN, 2 * PRICE, uint48(start + 1 days), 0, 0, type(uint256).max, PRICE);

        _assertNoBid(DESIGN, bob);
        assertEq(mercado.bidCountOf(DESIGN), 0);
    }

    /// @dev Whatever bid is in place and whatever price is named, the bid goes through exactly when the two match.
    function testFuzz_BidGoesThroughExactlyWhenItNamesThePriceInPlace(uint80 inPlace, uint80 named, uint80 price) public {
        price = uint80(bound(price, MIN_PRICE, type(uint80).max));
        // Half of the time bob has a bid in place.
        inPlace = inPlace % 2 == 0 ? 0 : uint80(bound(inPlace, MIN_PRICE, type(uint80).max));
        if (inPlace != 0) {
            vm.prank(bob);
            mercado.bid(DESIGN, inPlace, uint48(start + 1 days), 0, 0, type(uint256).max, 0);
        }
        // One time in four he names it; otherwise any number, which may happen to be it.
        if (named % 4 == 0) named = inPlace;
        bool matches = named == inPlace;

        vm.prank(bob);
        if (!matches) {
            vm.expectRevert(abi.encodeWithSelector(Mercado.BidNotAsExpected.selector, DESIGN, inPlace, named));
        }
        mercado.bid(DESIGN, price, uint48(start + 2 days), 0, 0, type(uint256).max, named);

        assertEq(mercado.bidOf(DESIGN, bob).price, matches ? price : inPlace);
        assertEq(mercado.bidOf(DESIGN, bob).expiresAt, matches ? uint48(start + 2 days) : inPlace != 0 ? uint48(start + 1 days) : 0);
        assertEq(mercado.bidCountOf(DESIGN), matches || inPlace != 0 ? 1 : 0);
    }

    // ------------------------------------------------------------------------------------------------------------
    // Withdrawing a bid
    // ------------------------------------------------------------------------------------------------------------

    function test_BidderWithdrawsTheBid() public {
        _bid(bob, PRICE);

        vm.expectEmit(address(mercado));
        emit Mercado.BidCancelled(DESIGN, bob);
        vm.prank(bob);
        mercado.cancelBid(DESIGN);

        _assertNoBid(DESIGN, bob);
    }

    function test_WithdrawWorksWhileSalesArePausedAndAfterTheBidExpired() public {
        _bid(bob, PRICE);
        vm.prank(admin);
        prenda.pause();
        vm.warp(start + MAX_DURATION + 1);

        vm.prank(bob);
        mercado.cancelBid(DESIGN);

        _assertNoBid(DESIGN, bob);
    }

    function test_WithdrawingABidTouchesNoOtherBid() public {
        _bid(bob, PRICE);
        _bid(carol, PRICE);
        vm.prank(bob);
        mercado.bid(OTHER_DESIGN, PRICE, uint48(start + 1 days), 0, 0, type(uint256).max, 0);

        vm.prank(bob);
        mercado.cancelBid(DESIGN);

        _assertNoBid(DESIGN, bob);
        assertEq(mercado.bidOf(DESIGN, carol).price, PRICE);
        assertEq(mercado.bidOf(OTHER_DESIGN, bob).price, PRICE);
    }

    function test_RevertWhen_WithdrawingABidThatDoesNotExist() public {
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NoBid.selector, DESIGN, bob));
        mercado.cancelBid(DESIGN);
    }

    /// @dev Nobody can withdraw the bid of somebody else: each account only reaches its own.
    function test_RevertWhen_SomeoneElseTriesToWithdrawTheBid() public {
        _bid(bob, PRICE);

        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NoBid.selector, DESIGN, stranger));
        mercado.cancelBid(DESIGN);

        assertEq(mercado.bidOf(DESIGN, bob).price, PRICE);
    }

    function test_RevertWhen_WithdrawingTheSameBidTwice() public {
        _bid(bob, PRICE);
        vm.startPrank(bob);
        mercado.cancelBid(DESIGN);

        vm.expectRevert(abi.encodeWithSelector(Mercado.NoBid.selector, DESIGN, bob));
        mercado.cancelBid(DESIGN);
        vm.stopPrank();
    }

    // ------------------------------------------------------------------------------------------------------------
    // Taking a bid
    // ------------------------------------------------------------------------------------------------------------

    function test_AcceptBidSplitsThePriceAndMovesTheNft() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, PRICE);

        vm.expectEmit(address(mercado));
        emit Mercado.Sold(TOKEN, alice, bob, PRICE, ROYALTY, FEE, true);
        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);

        // 100 USDT0: 95 to the seller, 3 to the brand, 2 to the treasury.
        assertEq(usdt.balanceOf(alice), 95 * 10 ** 6);
        assertEq(usdt.balanceOf(brand), 3 * 10 ** 6);
        assertEq(usdt.balanceOf(treasury), 2 * 10 ** 6);
        assertEq(usdt.balanceOf(bob), 0);
        assertEq(usdt.balanceOf(address(mercado)), 0);
        assertEq(usdt.balanceOf(address(prenda)), 0);
        assertEq(usdt.allowance(bob, address(mercado)), 0);
        assertEq(prenda.ownerOf(TOKEN), bob);
        assertEq(prenda.balanceOf(address(mercado)), 0);
        assertEq(prenda.transferCountOf(TOKEN), 1);
        _assertNoBid(DESIGN, bob);
    }

    function test_BidderCanClaimTheGarmentAndTheSellerCannot() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, PRICE);
        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Prenda.NotTokenHolder.selector, TOKEN, alice));
        prenda.claim(TOKEN, 0, bytes32(0));
        vm.prank(bob);
        prenda.claim(TOKEN, 0, bytes32(0));

        assertEq(prenda.balanceOf(bob), 0);
    }

    /// @dev The point of a bid for a design: the holder of any NFT of that design can take it.
    function test_AnyNftOfTheDesignCanTakeTheBid() public {
        _sellAndApprove(alice, TOKEN);
        _sellAndApprove(carol, TWIN);
        _fundAndBid(bob, PRICE);

        vm.prank(carol);
        mercado.acceptBid(TWIN, bob, PRICE);

        assertEq(prenda.ownerOf(TWIN), bob);
        assertEq(prenda.ownerOf(TOKEN), alice);
        assertEq(usdt.balanceOf(carol), PROCEEDS);
        assertEq(usdt.balanceOf(alice), 0);
    }

    /// @dev One bid buys one NFT: once it is taken, the next holder of the design finds nothing.
    function test_RevertWhen_TheBidWasAlreadyTaken() public {
        _sellAndApprove(alice, TOKEN);
        _sellAndApprove(carol, TWIN);
        _fundAndApprove(bob, 2 * uint256(PRICE));
        _bid(bob, PRICE);
        vm.prank(carol);
        mercado.acceptBid(TWIN, bob, PRICE);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NoBid.selector, DESIGN, bob));
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(prenda.ownerOf(TOKEN), alice);
        assertEq(usdt.balanceOf(bob), PRICE);
    }

    function test_RevertWhen_TheNftIsOfAnotherDesign() public {
        _sell(alice, OTHER, OTHER_DESIGN);
        _approveMercado(alice);
        _fundAndBid(bob, PRICE);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NoBid.selector, OTHER_DESIGN, bob));
        mercado.acceptBid(OTHER, bob, PRICE);

        assertEq(prenda.ownerOf(OTHER), alice);
        assertEq(usdt.balanceOf(bob), PRICE);
        assertEq(mercado.bidOf(DESIGN, bob).price, PRICE);
    }

    function test_AcceptBidWorksWithAnApprovalForThatNftOnly() public {
        _sell(alice, TOKEN, DESIGN);
        vm.prank(alice);
        prenda.approve(address(mercado), TOKEN);
        _fundAndBid(bob, PRICE);

        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(prenda.ownerOf(TOKEN), bob);
    }

    function test_AcceptBidWorksUntilTheLastSecondOfTheBid() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, PRICE);
        vm.warp(start + MAX_DURATION);

        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(prenda.ownerOf(TOKEN), bob);
    }

    function test_RevertWhen_TheBidExpired() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, PRICE);
        vm.warp(start + MAX_DURATION + 1);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Mercado.BidExpired.selector, DESIGN, bob, uint48(start + MAX_DURATION)));
        mercado.acceptBid(TOKEN, bob, PRICE);

        _assertNothingHappened();
        assertEq(usdt.balanceOf(bob), PRICE);
    }

    /// @dev The approval a holder gives the market lets nobody else sell that holder's NFT into a bid: neither a
    /// stranger nor the bidder, who would be buying at their own price.
    function test_RevertWhen_SomeoneWhoIsNotTheHolderTakesTheBid() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, PRICE);

        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NotHolder.selector, TOKEN, stranger));
        mercado.acceptBid(TOKEN, bob, PRICE);
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NotHolder.selector, TOKEN, bob));
        mercado.acceptBid(TOKEN, bob, PRICE);
        vm.prank(admin);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NotHolder.selector, TOKEN, admin));
        mercado.acceptBid(TOKEN, bob, PRICE);

        _assertNothingHappened();
        assertEq(usdt.balanceOf(bob), PRICE);
    }

    /// @dev Once transfers are opened a holder can approve a wallet for an NFT or for all of them. That wallet can
    /// move the NFT itself, but it cannot sell it into a bid: only the holder decides at what price the NFT goes.
    /// (The second review of the bids found that no test noticed a market that let it.)
    function test_RevertWhen_AWalletApprovedByTheHolderTakesTheBidAfterTransfersAreOpened() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, PRICE);
        vm.prank(admin);
        prenda.openTransfers();

        vm.prank(alice);
        prenda.approve(stranger, TOKEN);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NotHolder.selector, TOKEN, stranger));
        mercado.acceptBid(TOKEN, bob, PRICE);

        vm.prank(alice);
        prenda.setApprovalForAll(stranger, true);
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NotHolder.selector, TOKEN, stranger));
        mercado.acceptBid(TOKEN, bob, PRICE);

        _assertNothingHappened();
        assertEq(usdt.balanceOf(bob), PRICE);
    }

    /// @dev A bidder that bids very low cannot pull an NFT out of a holder who approved the market.
    function test_RevertWhen_TheBidderTriesToBuyAnApprovedNftAtTheirOwnPrice() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, MIN_PRICE);

        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NotHolder.selector, TOKEN, bob));
        mercado.acceptBid(TOKEN, bob, MIN_PRICE);

        assertEq(prenda.ownerOf(TOKEN), alice);
        assertEq(usdt.balanceOf(bob), MIN_PRICE);
    }

    function test_RevertWhen_TakingABidWithoutApprovingTheMarket() public {
        _sell(alice, TOKEN, DESIGN);
        _fundAndBid(bob, PRICE);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Mercado.MarketNotApproved.selector, TOKEN));
        mercado.acceptBid(TOKEN, bob, PRICE);

        _assertNothingHappened();
    }

    function test_RevertWhen_TakingABidWithAnNftThatDoesNotExist() public {
        _fundAndBid(bob, PRICE);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721NonexistentToken.selector, TOKEN));
        mercado.acceptBid(TOKEN, bob, PRICE);
    }

    /// @dev A garment that was claimed has no NFT any more: nothing can be sold with its number.
    function test_RevertWhen_TakingABidWithAGarmentThatWasClaimed() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, PRICE);
        vm.prank(alice);
        prenda.claim(TOKEN, 0, bytes32(0));

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(IERC721Errors.ERC721NonexistentToken.selector, TOKEN));
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(usdt.balanceOf(bob), PRICE);
        assertEq(mercado.bidOf(DESIGN, bob).price, PRICE);
    }

    function test_RevertWhen_ThereIsNoBidFromThatBidder() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, PRICE);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NoBid.selector, DESIGN, carol));
        mercado.acceptBid(TOKEN, carol, PRICE);

        _assertNothingHappened();
    }

    function test_RevertWhen_TheBidWasWithdrawn() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, PRICE);
        vm.prank(bob);
        mercado.cancelBid(DESIGN);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NoBid.selector, DESIGN, bob));
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(prenda.ownerOf(TOKEN), alice);
        assertEq(usdt.balanceOf(bob), PRICE);
    }

    /// @dev Alice saw a bid of 100. Bob lowers it to 10 just before her sale lands: she must not sell for 10.
    function test_RevertWhen_TheBidderLoweredThePrice() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, PRICE);
        _bid(bob, MIN_PRICE);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Mercado.PriceNotAsExpected.selector, TOKEN, MIN_PRICE, uint256(PRICE)));
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(prenda.ownerOf(TOKEN), alice);
        assertEq(usdt.balanceOf(bob), PRICE);
        assertEq(usdt.balanceOf(alice), 0);
    }

    /// @dev The price has to be exactly the one the seller saw, as in a purchase. Alice saw a bid of 100 and bob
    /// raises it to 200 just before her sale lands: the sale she signed was for 100, and it does not go through.
    function test_RevertWhen_TheBidderRaisedThePrice() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndApprove(bob, 2 * uint256(PRICE));
        _bid(bob, PRICE);
        _bid(bob, 2 * PRICE);

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(Mercado.PriceNotAsExpected.selector, TOKEN, 2 * PRICE, uint256(PRICE))
        );
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(prenda.ownerOf(TOKEN), alice);
        assertEq(usdt.balanceOf(bob), 2 * uint256(PRICE));
        assertEq(mercado.bidOf(DESIGN, bob).price, 2 * PRICE);
    }

    function test_RevertWhen_TheStatedPriceOnlyMatchesInItsLowerBits() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, PRICE);
        uint256 stated = (uint256(1) << 80) + PRICE;

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Mercado.PriceNotAsExpected.selector, TOKEN, PRICE, stated));
        mercado.acceptBid(TOKEN, bob, stated);

        _assertNothingHappened();
    }

    // ------------------------------------------------------------------------------------------------------------
    // The storage the bidder accepts
    // ------------------------------------------------------------------------------------------------------------

    /// @dev The most the storage of a garment sold with {_sellWithStorage} can ever cost.
    uint80 internal constant CEILING = 20 * 10 ** 6;

    /// @dev A garment with one free month of storage and then 5 USDT0 for every 30 days, up to 20.
    function _sellWithStorage(address to, uint256 tokenId) internal {
        minter.mint(
            to,
            tokenId,
            Prenda.StorageTerms({freePeriod: 30 days, feePerPeriod: 5 * 10 ** 6, maxFee: CEILING}),
            DESIGN
        );
        _approveMercado(to);
    }

    /// @dev `bidder` has the money and bids PRICE for a garment whose storage can cost `maxStorageFee` at most.
    function _fundAndBidAccepting(address bidder, uint80 maxStorageFee) internal {
        _fundAndApprove(bidder, PRICE);
        uint80 inPlace = mercado.bidOf(DESIGN, bidder).price;
        vm.prank(bidder);
        mercado.bid(DESIGN, PRICE, uint48(block.timestamp + MAX_DURATION), maxStorageFee, 0, type(uint256).max, inPlace);
    }

    /// @dev What the bid looks at is the ceiling of the storage rules of the garment, not what it owes today: a
    /// garment that owes nothing yet cannot take a bid that accepts less than its storage can come to cost.
    function test_RevertWhen_TheStorageOfTheNftCanCostMoreThanTheBidAccepts() public {
        _sellWithStorage(alice, TOKEN);
        assertEq(prenda.storageFeeOf(TOKEN), 0);
        _fundAndBidAccepting(bob, CEILING - 1);

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(Mercado.StorageCeilingAboveBid.selector, TOKEN, uint256(CEILING), CEILING - 1)
        );
        mercado.acceptBid(TOKEN, bob, PRICE);

        _assertNothingHappened();
        assertEq(usdt.balanceOf(bob), PRICE);
    }

    function test_RevertWhen_TheBidAcceptsNoStorageAndTheNftHasAStorageFee() public {
        _sellWithStorage(alice, TOKEN);
        _fundAndBid(bob, PRICE);

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(Mercado.StorageCeilingAboveBid.selector, TOKEN, uint256(CEILING), uint80(0))
        );
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(prenda.ownerOf(TOKEN), alice);
    }

    function test_AcceptBidWorksWhenTheCeilingIsExactlyWhatTheBidAccepts() public {
        _sellWithStorage(alice, TOKEN);
        vm.warp(start + 60 days);
        assertEq(prenda.storageFeeOf(TOKEN), 5 * 10 ** 6);
        _fundAndBidAccepting(bob, CEILING);

        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(prenda.ownerOf(TOKEN), bob);
        // The storage fee is not part of the sale: the new holder pays it when claiming the garment.
        assertEq(usdt.balanceOf(alice), PROCEEDS);
        assertEq(prenda.storageFeeOf(TOKEN), 5 * 10 ** 6);
    }

    /// @dev Under the ceiling the bid accepts, what the garment owes on the day of the sale does not matter: the
    /// one that owes nothing and the one that already owes everything take the same bid.
    function test_GarmentsUnderTheCeilingTakeTheBidWhateverTheyOweToday() public {
        _sellWithStorage(alice, TOKEN);
        vm.warp(start + 400 days);
        _sellWithStorage(carol, TWIN);
        assertEq(prenda.storageFeeOf(TOKEN), CEILING);
        assertEq(prenda.storageFeeOf(TWIN), 0);
        _fundAndBidAccepting(bob, CEILING);
        _fundAndBidAccepting(stranger, CEILING);

        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);
        vm.prank(carol);
        mercado.acceptBid(TWIN, stranger, PRICE);

        assertEq(prenda.ownerOf(TOKEN), bob);
        assertEq(prenda.ownerOf(TWIN), stranger);
    }

    /// @dev Time does not change which garments a bid accepts: what a garment owes grows, its ceiling never moves.
    function test_BidKeepsAcceptingTheNftAsItsStorageFeeGrows() public {
        minter.mint(
            alice,
            TOKEN,
            Prenda.StorageTerms({freePeriod: 0, feePerPeriod: 5 * 10 ** 6, maxFee: CEILING}),
            DESIGN
        );
        _approveMercado(alice);
        _fundAndBidAccepting(bob, CEILING);
        assertEq(prenda.storageFeeOf(TOKEN), 0);

        // The last second of the bid: the garment owes its first instalment by now.
        vm.warp(start + MAX_DURATION);
        assertEq(prenda.storageFeeOf(TOKEN), 5 * 10 ** 6);
        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(prenda.ownerOf(TOKEN), bob);
    }

    /// @dev The administration can give garments more free storage. That lowers what a garment owes, not what its
    /// storage can come to cost: the bid that did not accept it still does not.
    function test_RevertWhen_TheStorageFeeWasWaivedButTheCeilingIsStillAboveTheBid() public {
        _sellWithStorage(alice, TOKEN);
        vm.warp(start + 60 days);
        _fundAndBidAccepting(bob, CEILING - 1);
        vm.prank(admin);
        prenda.extendFreeStorageForAll(uint48(block.timestamp + 30 days));
        assertEq(prenda.storageFeeOf(TOKEN), 0);

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(Mercado.StorageCeilingAboveBid.selector, TOKEN, uint256(CEILING), CEILING - 1)
        );
        mercado.acceptBid(TOKEN, bob, PRICE);
    }

    /// @dev What the second review of the bids found: somebody who can create NFTs makes a new one with the
    /// fingerprint of a design people bid for and with storage that costs much more, to sell it into their bids.
    /// The bid accepts the garments of the design as they were sold, and not that one.
    function test_RevertWhen_ANewNftOfTheDesignWithDearerStorageIsSoldIntoTheBid() public {
        _sellWithStorage(alice, TOKEN);
        _fundAndBidAccepting(bob, CEILING);
        minter.mint(
            carol,
            TWIN,
            Prenda.StorageTerms({freePeriod: 0, feePerPeriod: 100 * 10 ** 6, maxFee: 100 * 10 ** 6}),
            DESIGN
        );
        _approveMercado(carol);
        assertEq(prenda.storageFeeOf(TWIN), 0);

        vm.prank(carol);
        vm.expectRevert(
            abi.encodeWithSelector(Mercado.StorageCeilingAboveBid.selector, TWIN, uint256(100 * 10 ** 6), CEILING)
        );
        mercado.acceptBid(TWIN, bob, PRICE);

        assertEq(prenda.ownerOf(TWIN), carol);
        assertEq(usdt.balanceOf(bob), PRICE);
    }

    function testFuzz_BidAcceptsTheNftExactlyWhenItsCeilingIsNotAboveWhatItAccepts(uint80 ceiling, uint80 accepted) public {
        ceiling = uint80(bound(ceiling, 0, 1_000 * 10 ** 6));
        accepted = uint80(bound(accepted, 0, 1_000 * 10 ** 6));
        // Storage rules have a ceiling of zero exactly when they charge nothing.
        minter.mint(
            alice,
            TOKEN,
            Prenda.StorageTerms({freePeriod: 0, feePerPeriod: ceiling == 0 ? 0 : 1, maxFee: ceiling}),
            DESIGN
        );
        _approveMercado(alice);
        _fundAndBidAccepting(bob, accepted);

        vm.prank(alice);
        if (ceiling > accepted) {
            vm.expectRevert(
                abi.encodeWithSelector(Mercado.StorageCeilingAboveBid.selector, TOKEN, uint256(ceiling), accepted)
            );
        }
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(prenda.ownerOf(TOKEN), ceiling > accepted ? alice : bob);
    }

    // ------------------------------------------------------------------------------------------------------------
    // The numbers of NFT the bidder accepts
    // ------------------------------------------------------------------------------------------------------------

    /// @dev `bidder` has the money and bids PRICE for a garment of the design numbered from `first` to `last`.
    function _fundAndBidForNumbers(address bidder, uint256 first, uint256 last) internal {
        _fundAndApprove(bidder, PRICE);
        uint80 inPlace = mercado.bidOf(DESIGN, bidder).price;
        vm.prank(bidder);
        mercado.bid(DESIGN, PRICE, uint48(block.timestamp + MAX_DURATION), 0, first, last, inPlace);
    }

    function test_BidRecordsTheNumbersItAccepts() public {
        uint48 expiresAt = uint48(start + 1 days);
        vm.expectEmit(address(mercado));
        emit Mercado.BidPlaced(DESIGN, bob, PRICE, expiresAt, 3, 201, 203);
        vm.prank(bob);
        mercado.bid(DESIGN, PRICE, expiresAt, 3, 201, 203, 0);

        Mercado.Bid memory recorded = mercado.bidOf(DESIGN, bob);
        assertEq(recorded.firstTokenId, 201);
        assertEq(recorded.lastTokenId, 203);
    }

    function test_BidAgainChangesTheNumbersItAccepts() public {
        _fundAndBidForNumbers(bob, 5, 9);
        _fundAndBidForNumbers(bob, TOKEN, TWIN);

        Mercado.Bid memory recorded = mercado.bidOf(DESIGN, bob);
        assertEq(recorded.firstTokenId, TOKEN);
        assertEq(recorded.lastTokenId, TWIN);
    }

    function test_RevertWhen_TheNumbersOfTheBidAreBackwards() public {
        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(Mercado.InvalidTokenRange.selector, uint256(2), uint256(1)));
        mercado.bid(DESIGN, PRICE, uint48(start + 1 days), 0, 2, 1, 0);

        _assertNoBid(DESIGN, bob);
        assertEq(mercado.bidCountOf(DESIGN), 0);
    }

    function test_BidForOneNumberIsTakenWithThatNft() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBidForNumbers(bob, TOKEN, TOKEN);

        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(prenda.ownerOf(TOKEN), bob);
    }

    function test_RevertWhen_TheNftIsBelowTheNumbersOfTheBid() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBidForNumbers(bob, TOKEN + 1, TOKEN + 5);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Mercado.TokenOutsideBid.selector, TOKEN, TOKEN + 1, TOKEN + 5));
        mercado.acceptBid(TOKEN, bob, PRICE);

        _assertNothingHappened();
    }

    function test_RevertWhen_TheNftIsAboveTheNumbersOfTheBid() public {
        _sellAndApprove(alice, TOKEN);
        _sellAndApprove(carol, TWIN);
        _fundAndBidForNumbers(bob, 0, TOKEN);

        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(Mercado.TokenOutsideBid.selector, TWIN, uint256(0), TOKEN));
        mercado.acceptBid(TWIN, bob, PRICE);
        assertEq(prenda.ownerOf(TWIN), carol);

        // The garment inside the numbers of the same bid takes it.
        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);
        assertEq(prenda.ownerOf(TOKEN), bob);
    }

    function test_BothEndsOfTheNumbersOfTheBidAreAccepted() public {
        _sellAndApprove(alice, TOKEN);
        _sellAndApprove(carol, TWIN);
        _fundAndBidForNumbers(bob, TOKEN, TWIN);
        _fundAndBidForNumbers(stranger, TOKEN, TWIN);

        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);
        vm.prank(carol);
        mercado.acceptBid(TWIN, stranger, PRICE);

        assertEq(prenda.ownerOf(TOKEN), bob);
        assertEq(prenda.ownerOf(TWIN), stranger);
    }

    /// @dev What the second review of the bids found: whoever can create NFTs makes new ones with the fingerprint
    /// of a design people bid for and sells them into every bid. A number is never used twice, so the bid for the
    /// numbers that existed cannot be taken with a number that came later.
    function test_RevertWhen_AnNftCreatedAfterTheBidIsSoldIntoIt() public {
        _sellAndApprove(alice, TOKEN);
        _sellAndApprove(alice, TWIN);
        _fundAndBidForNumbers(bob, TOKEN, TWIN);
        uint256 newcomer = 50;
        _sellAndApprove(carol, newcomer);
        assertEq(prenda.contentHashOf(newcomer), DESIGN);

        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(Mercado.TokenOutsideBid.selector, newcomer, TOKEN, TWIN));
        mercado.acceptBid(newcomer, bob, PRICE);

        assertEq(prenda.ownerOf(newcomer), carol);
        assertEq(usdt.balanceOf(bob), PRICE);
        assertEq(mercado.bidOf(DESIGN, bob).price, PRICE);
    }

    function testFuzz_BidIsTakenOnlyWithANumberItAccepts(uint256 first, uint256 last, uint256 tokenId) public {
        tokenId = bound(tokenId, 1, type(uint64).max);
        if (first > last) (first, last) = (last, first);
        _sellAndApprove(alice, tokenId);
        _fundAndBidForNumbers(bob, first, last);

        bool accepted = tokenId >= first && tokenId <= last;
        vm.prank(alice);
        if (!accepted) vm.expectRevert(abi.encodeWithSelector(Mercado.TokenOutsideBid.selector, tokenId, first, last));
        mercado.acceptBid(tokenId, bob, PRICE);

        assertEq(prenda.ownerOf(tokenId), accepted ? bob : alice);
    }

    // ------------------------------------------------------------------------------------------------------------
    // Bids and listings together
    // ------------------------------------------------------------------------------------------------------------

    /// @dev Alice asks 200 for her NFT and then takes a bid of 100 for it: her listing is gone with the sale.
    function test_AcceptBidRemovesTheListingOfThatNft() public {
        _sellAndApprove(alice, TOKEN);
        vm.prank(alice);
        mercado.list(TOKEN, 2 * PRICE, uint48(start + MAX_DURATION));
        _fundAndBid(bob, PRICE);

        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(mercado.listingOf(TOKEN).seller, address(0));
        assertEq(mercado.listingOf(TOKEN).price, 0);
        _fundAndApprove(carol, 2 * uint256(PRICE));
        vm.prank(carol);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NotListed.selector, TOKEN));
        mercado.buy(TOKEN, 2 * uint256(PRICE));
        assertEq(prenda.ownerOf(TOKEN), bob);
    }

    /// @dev The record of a listing can outlive its seller's hold on the NFT. Alice lists at 200, the NFT moves to
    /// carol through another market, and carol takes bob's bid with it: the record alice left is gone with the
    /// sale, so nothing is left for the day the NFT is back in alice's hands.
    function test_AcceptBidRemovesTheListingAPreviousHolderLeftForThatNft() public {
        OpenMarketMock otherMarket = new OpenMarketMock(prenda);
        vm.prank(admin);
        prenda.authorizeMarket(address(otherMarket));
        _sellAndApprove(alice, TOKEN);
        vm.startPrank(alice);
        mercado.list(TOKEN, 2 * PRICE, uint48(start + MAX_DURATION));
        prenda.setApprovalForAll(address(otherMarket), true);
        vm.stopPrank();
        otherMarket.move(alice, carol, TOKEN);
        assertEq(mercado.listingOf(TOKEN).seller, alice, "the record is still there, though it cannot be taken");
        _approveMercado(carol);
        _fundAndBid(bob, PRICE);

        vm.prank(carol);
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(prenda.ownerOf(TOKEN), bob);
        assertEq(usdt.balanceOf(carol), PROCEEDS);
        assertEq(mercado.listingOf(TOKEN).seller, address(0));
        assertEq(mercado.listingOf(TOKEN).price, 0);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NotListed.selector, TOKEN));
        mercado.cancel(TOKEN);
    }

    /// @dev Having the NFT listed changes nothing about which bids it can take: the ceiling of its storage is
    /// compared with what the bid accepts all the same.
    function test_RevertWhen_AListedNftWhoseStorageCanCostMoreIsSoldIntoTheBid() public {
        _sellWithStorage(alice, TOKEN);
        vm.prank(alice);
        mercado.list(TOKEN, 2 * PRICE, uint48(start + MAX_DURATION));
        _fundAndBidAccepting(bob, CEILING - 1);

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(Mercado.StorageCeilingAboveBid.selector, TOKEN, uint256(CEILING), CEILING - 1)
        );
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(prenda.ownerOf(TOKEN), alice);
        assertEq(mercado.listingOf(TOKEN).seller, alice, "the listing is still there");
        assertEq(usdt.balanceOf(bob), PRICE);
    }

    function test_AcceptBidLeavesOtherBidsAndOtherListingsUntouched() public {
        _sellAndApprove(alice, TOKEN);
        _sell(alice, TWIN, DESIGN);
        vm.prank(alice);
        mercado.list(TWIN, 2 * PRICE, uint48(start + MAX_DURATION));
        _fundAndBid(bob, PRICE);
        _fundAndBid(carol, PRICE);

        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(mercado.bidOf(DESIGN, carol).price, PRICE);
        assertEq(mercado.listingOf(TWIN).seller, alice);
        assertEq(usdt.balanceOf(carol), PRICE);
        // The listing of the other NFT still sells.
        _fundAndApprove(stranger, 2 * uint256(PRICE));
        vm.prank(stranger);
        mercado.buy(TWIN, 2 * uint256(PRICE));
        assertEq(prenda.ownerOf(TWIN), stranger);
    }

    /// @dev Buying a listing does not use up the bid the buyer had for that design.
    function test_BuyingAListingLeavesTheBidOfTheBuyerInPlace() public {
        _sellAndApprove(alice, TOKEN);
        vm.prank(alice);
        mercado.list(TOKEN, PRICE, uint48(start + MAX_DURATION));
        _fundAndApprove(bob, PRICE);
        _bid(bob, MIN_PRICE);

        vm.prank(bob);
        mercado.buy(TOKEN, PRICE);

        assertEq(prenda.ownerOf(TOKEN), bob);
        assertEq(mercado.bidOf(DESIGN, bob).price, MIN_PRICE);
    }

    function test_TheBidderCanSellAgainAndTheNftKeepsMoving() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, PRICE);
        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);

        _approveMercado(bob);
        _fundAndBid(carol, 2 * PRICE);
        vm.prank(bob);
        mercado.acceptBid(TOKEN, carol, 2 * uint256(PRICE));

        assertEq(prenda.ownerOf(TOKEN), carol);
        assertEq(prenda.transferCountOf(TOKEN), 2);
        // Alice got 95, bob paid 100 and got 190, the brand got 3 + 6 and the treasury 2 + 4.
        assertEq(usdt.balanceOf(alice), 95 * 10 ** 6);
        assertEq(usdt.balanceOf(bob), 190 * 10 ** 6);
        assertEq(usdt.balanceOf(brand), 9 * 10 ** 6);
        assertEq(usdt.balanceOf(treasury), 6 * 10 ** 6);
    }

    /// @dev Pointless but harmless: the holder pays the 3% of the brand and the 2% of the treasury, and keeps
    /// the NFT.
    function test_HolderCanTakeTheirOwnBid() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(alice, PRICE);

        vm.prank(alice);
        mercado.acceptBid(TOKEN, alice, PRICE);

        assertEq(prenda.ownerOf(TOKEN), alice);
        assertEq(prenda.transferCountOf(TOKEN), 1);
        assertEq(usdt.balanceOf(alice), PROCEEDS);
        assertEq(usdt.balanceOf(brand), ROYALTY);
        assertEq(usdt.balanceOf(treasury), FEE);
        _assertNoBid(DESIGN, alice);
    }

    // ------------------------------------------------------------------------------------------------------------
    // Where the money goes, and when it cannot go
    // ------------------------------------------------------------------------------------------------------------

    function test_SharesGoToTheTreasuryAndTheBrandInForceAtThatMoment() public {
        address newTreasury = makeAddr("new treasury");
        address newBrand = makeAddr("new brand");
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, PRICE);
        vm.prank(admin);
        prenda.proposeTreasury(newTreasury);
        vm.prank(newTreasury);
        prenda.acceptTreasury();
        vm.prank(brand);
        mercado.proposeRoyaltyRecipient(newBrand);
        vm.prank(newBrand);
        mercado.acceptRoyaltyRecipient();

        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(usdt.balanceOf(newTreasury), FEE);
        assertEq(usdt.balanceOf(newBrand), ROYALTY);
        assertEq(usdt.balanceOf(treasury), 0);
        assertEq(usdt.balanceOf(brand), 0);
    }

    function test_AcceptBidTakesOnlyThePriceWhenMoreWasApproved() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndApprove(bob, 5 * uint256(PRICE));
        _bid(bob, PRICE);

        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(usdt.balanceOf(bob), 4 * uint256(PRICE));
    }

    function test_BothSharesRoundDownInFavourOfTheSeller() public {
        // 10.000049 USDT0: 2% is 0.20000098, which rounds down to 0.200000, and 3% is 0.30000147, which rounds
        // down to 0.300001. The seller keeps the two fractions.
        uint80 price = 10_000_049;
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, price);

        vm.expectEmit(address(mercado));
        emit Mercado.Sold(TOKEN, alice, bob, price, 300_001, 200_000, true);
        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, price);

        assertEq(usdt.balanceOf(treasury), 200_000);
        assertEq(usdt.balanceOf(brand), 300_001);
        assertEq(usdt.balanceOf(alice), 9_500_048);
    }

    /// @dev A bid is a promise, not a deposit: if the bidder did not approve the money, nothing is sold.
    function test_RevertWhen_TheBidderDidNotApproveThePrice() public {
        _sellAndApprove(alice, TOKEN);
        vm.prank(bob);
        usdt.mint(PRICE);
        _bid(bob, PRICE);

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, address(mercado), 0, PROCEEDS)
        );
        mercado.acceptBid(TOKEN, bob, PRICE);

        _assertNothingHappened();
        assertEq(usdt.balanceOf(bob), PRICE);
    }

    /// @dev One unit short: the seller's part and the brand's go through, the treasury's does not, and so nothing
    /// goes through.
    function test_RevertWhen_TheBidderApprovedOneUnitLess() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndApprove(bob, uint256(PRICE) - 1);
        vm.prank(bob);
        usdt.mint(1);
        _bid(bob, PRICE);

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, address(mercado), FEE - 1, FEE)
        );
        mercado.acceptBid(TOKEN, bob, PRICE);

        _assertNothingHappened();
        assertEq(usdt.balanceOf(bob), PRICE);
    }

    function test_RevertWhen_TheBidderApprovedOnlyTheSellersPart() public {
        _sellAndApprove(alice, TOKEN);
        vm.startPrank(bob);
        usdt.mint(PRICE);
        usdt.approve(address(mercado), PROCEEDS);
        vm.stopPrank();
        _bid(bob, PRICE);

        vm.prank(alice);
        vm.expectRevert(
            abi.encodeWithSelector(IERC20Errors.ERC20InsufficientAllowance.selector, address(mercado), 0, ROYALTY)
        );
        mercado.acceptBid(TOKEN, bob, PRICE);

        _assertNothingHappened();
        assertEq(usdt.balanceOf(bob), PRICE);
    }

    function test_RevertWhen_TheBidderDoesNotHaveTheMoney() public {
        _sellAndApprove(alice, TOKEN);
        vm.prank(bob);
        usdt.approve(address(mercado), PRICE);
        _bid(bob, PRICE);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(IERC20Errors.ERC20InsufficientBalance.selector, bob, 0, PROCEEDS));
        mercado.acceptBid(TOKEN, bob, PRICE);

        _assertNothingHappened();
    }

    /// @dev The bidder spent part of the money after bidding: there is enough for the seller but not for the rest.
    function test_RevertWhen_TheBidderHasOnlyPartOfTheMoney() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, PRICE);
        vm.prank(bob);
        usdt.transfer(stranger, FEE);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(IERC20Errors.ERC20InsufficientBalance.selector, bob, 0, FEE));
        mercado.acceptBid(TOKEN, bob, PRICE);

        _assertNothingHappened();
        assertEq(usdt.balanceOf(bob), uint256(PRICE) - FEE);
    }

    function test_RevertWhen_TakingABidWhileSalesArePaused() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, PRICE);
        vm.prank(admin);
        prenda.pause();

        vm.prank(alice);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        mercado.acceptBid(TOKEN, bob, PRICE);

        _assertNothingHappened();
        assertEq(usdt.balanceOf(bob), PRICE);

        // Once sales resume, the same bid is taken.
        vm.prank(admin);
        prenda.unpause();
        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);
        assertEq(prenda.ownerOf(TOKEN), bob);
    }

    function test_RevertWhen_TakingABidOnAMarketThatWasDisabled() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, PRICE);
        vm.prank(admin);
        prenda.disableMarket(address(mercado));

        // A disabled market is nobody's operator any more: for the NFT contract, alice no longer approves it.
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Mercado.MarketNotApproved.selector, TOKEN));
        mercado.acceptBid(TOKEN, bob, PRICE);

        _assertNothingHappened();
        assertEq(usdt.balanceOf(bob), PRICE);
    }

    /// @dev On a market that was disabled a bid is a note that buys nothing: it can still be made, changed and
    /// withdrawn, and no holder can take it.
    function test_BidsOnADisabledMarketCanBeMadeAndWithdrawnAndNeverTaken() public {
        _sellAndApprove(alice, TOKEN);
        vm.prank(admin);
        prenda.disableMarket(address(mercado));

        _fundAndBid(bob, PRICE);
        _bid(bob, MIN_PRICE);
        assertEq(mercado.bidOf(DESIGN, bob).price, MIN_PRICE);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Mercado.MarketNotApproved.selector, TOKEN));
        mercado.acceptBid(TOKEN, bob, MIN_PRICE);

        vm.prank(bob);
        mercado.cancelBid(DESIGN);
        _assertNoBid(DESIGN, bob);
        assertEq(prenda.ownerOf(TOKEN), alice);
        assertEq(usdt.balanceOf(bob), PRICE);
    }

    function test_BidsKeepWorkingAfterTransfersAreOpened() public {
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, PRICE);
        vm.prank(admin);
        prenda.openTransfers();

        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(prenda.ownerOf(TOKEN), bob);
    }

    function testFuzz_AcceptBidSplitsThePriceExactlyAndNothingStaysInTheContracts(uint80 price) public {
        price = uint80(bound(price, MIN_PRICE, 10_000 * 10 ** 6));
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, price);

        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, price);

        uint256 fee = (uint256(price) * 2) / 100;
        uint256 royalty = (uint256(price) * 3) / 100;
        assertEq(usdt.balanceOf(treasury), fee);
        assertEq(usdt.balanceOf(brand), royalty);
        assertEq(usdt.balanceOf(alice), price - royalty - fee);
        assertEq(usdt.balanceOf(alice) + usdt.balanceOf(brand) + usdt.balanceOf(treasury), price);
        assertGt(fee, 0);
        assertGt(royalty, 0);
        assertEq(usdt.balanceOf(bob), 0);
        assertEq(usdt.balanceOf(address(mercado)), 0);
        assertEq(usdt.balanceOf(address(prenda)), 0);
        assertEq(prenda.ownerOf(TOKEN), bob);
    }

    /// @dev Whatever the bid and whatever the seller states, the sale happens only at exactly the price of the bid.
    function testFuzz_ABidIsOnlyTakenAtItsExactPrice(uint80 bidPrice, uint256 statedPrice) public {
        bidPrice = uint80(bound(bidPrice, MIN_PRICE, 10_000 * 10 ** 6));
        vm.assume(statedPrice != bidPrice);
        _sellAndApprove(alice, TOKEN);
        _fundAndBid(bob, bidPrice);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(Mercado.PriceNotAsExpected.selector, TOKEN, bidPrice, statedPrice));
        mercado.acceptBid(TOKEN, bob, statedPrice);

        assertEq(prenda.ownerOf(TOKEN), alice);
        assertEq(usdt.balanceOf(bob), bidPrice);
    }

    // ------------------------------------------------------------------------------------------------------------
    // A payment token that calls the bidder back, one that answers false and one whose issuer blocks accounts
    // (models of what USDT0's issuer could do, not the real USDT0)
    // ------------------------------------------------------------------------------------------------------------

    /// @dev By the time the bidder pays, the bid is already used up: it cannot be withdrawn from inside the
    /// payment, and a new bid made there is a new bid, which buys nothing by itself.
    function test_BidderGainsNothingFromInsideThePayment() public {
        CallbackTokenMock token = new CallbackTokenMock();
        (Prenda otherPrenda, OpenMinterMock otherMinter, Mercado otherMercado) = _deployWith(token);
        otherMinter.mint(alice, TOKEN, Prenda.StorageTerms(0, 0, 0), DESIGN);
        vm.prank(alice);
        otherPrenda.setApprovalForAll(address(otherMercado), true);
        ReentrantBidderMock bidder = new ReentrantBidderMock(otherMercado);
        token.mint(address(bidder), 2 * uint256(PRICE));
        bidder.bid(token, DESIGN, PRICE, uint48(start + MAX_DURATION));

        vm.prank(alice);
        otherMercado.acceptBid(TOKEN, address(bidder), PRICE);

        assertTrue(bidder.callbackRan());
        assertFalse(bidder.withdrawalWorked());
        assertEq(bytes4(bidder.withdrawalError()), Mercado.NoBid.selector);
        assertTrue(bidder.newBidWorked());
        assertEq(otherPrenda.ownerOf(TOKEN), address(bidder));
        assertEq(token.balanceOf(alice), PROCEEDS);
        assertEq(token.balanceOf(brand), ROYALTY);
        assertEq(token.balanceOf(treasury), FEE);
        // It paid once, and the bid it made inside the payment stands as any other bid.
        assertEq(token.balanceOf(address(bidder)), PRICE);
        assertEq(otherMercado.bidOf(DESIGN, address(bidder)).price, PRICE);
    }

    /// @dev A payment token that answers false instead of failing must not give the NFT away.
    function test_RevertWhen_ThePaymentTokenAnswersFalse() public {
        FalseReturningTokenMock token = new FalseReturningTokenMock();
        (Prenda otherPrenda, OpenMinterMock otherMinter, Mercado otherMercado) = _deployWith(IERC20(address(token)));
        otherMinter.mint(alice, TOKEN, Prenda.StorageTerms(0, 0, 0), DESIGN);
        vm.prank(alice);
        otherPrenda.setApprovalForAll(address(otherMercado), true);
        vm.prank(bob);
        otherMercado.bid(DESIGN, PRICE, uint48(start + MAX_DURATION), 0, 0, type(uint256).max, 0);

        // Bob has neither the money nor an approval.
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SafeERC20.SafeERC20FailedOperation.selector, address(token)));
        otherMercado.acceptBid(TOKEN, bob, PRICE);
        assertEq(otherPrenda.ownerOf(TOKEN), alice);

        // Now he has enough for the seller's part and the brand's, but not for the treasury's.
        token.mint(bob, uint256(PRICE) - FEE);
        vm.prank(bob);
        token.approve(address(otherMercado), PRICE);
        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(SafeERC20.SafeERC20FailedOperation.selector, address(token)));
        otherMercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(otherPrenda.ownerOf(TOKEN), alice);
        assertEq(token.balanceOf(alice), 0);
        assertEq(token.balanceOf(bob), uint256(PRICE) - FEE);
        assertEq(otherMercado.bidOf(DESIGN, bob).price, PRICE);
    }

    function _blocklistSetup() internal returns (BlocklistTokenMock token, Mercado otherMercado, Prenda otherPrenda) {
        token = new BlocklistTokenMock();
        OpenMinterMock otherMinter;
        (otherPrenda, otherMinter, otherMercado) = _deployWith(token);
        otherMinter.mint(alice, TOKEN, Prenda.StorageTerms(0, 0, 0), DESIGN);
        vm.prank(alice);
        otherPrenda.setApprovalForAll(address(otherMercado), true);
        token.mint(bob, PRICE);
        vm.startPrank(bob);
        token.approve(address(otherMercado), PRICE);
        otherMercado.bid(DESIGN, PRICE, uint48(start + MAX_DURATION), 0, 0, type(uint256).max, 0);
        vm.stopPrank();
    }

    function test_AcceptBidReachesASellerABrandAndATreasuryThatTheIssuerBlocked() public {
        (BlocklistTokenMock token, Mercado otherMercado, Prenda otherPrenda) = _blocklistSetup();
        token.setBlocked(alice, true);
        token.setBlocked(brand, true);
        token.setBlocked(treasury, true);

        vm.prank(alice);
        otherMercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(token.balanceOf(alice), PROCEEDS);
        assertEq(token.balanceOf(brand), ROYALTY);
        assertEq(token.balanceOf(treasury), FEE);
        assertEq(otherPrenda.ownerOf(TOKEN), bob);
    }

    /// @dev A sale pays three accounts. If any one of them cannot receive the payment token, a bid sale stops with
    /// nothing done, and the bid stays as it was.
    function test_RevertWhen_AnyOfTheThreeAccountsABidSalePaysCannotReceive() public {
        address[3] memory payees = [alice, brand, treasury];
        for (uint256 i = 0; i < payees.length; i++) {
            ReceiverBlocklistTokenMock token = new ReceiverBlocklistTokenMock();
            (Prenda otherPrenda, OpenMinterMock otherMinter, Mercado otherMercado) = _deployWith(token);
            otherMinter.mint(alice, TOKEN, Prenda.StorageTerms(0, 0, 0), DESIGN);
            vm.prank(alice);
            otherPrenda.setApprovalForAll(address(otherMercado), true);
            token.mint(bob, PRICE);
            vm.startPrank(bob);
            token.approve(address(otherMercado), PRICE);
            otherMercado.bid(DESIGN, PRICE, uint48(start + MAX_DURATION), 0, 0, type(uint256).max, 0);
            vm.stopPrank();
            token.setCannotReceive(payees[i], true);

            vm.prank(alice);
            vm.expectRevert(abi.encodeWithSelector(ReceiverBlocklistTokenMock.BlockedReceiver.selector, payees[i]));
            otherMercado.acceptBid(TOKEN, bob, PRICE);

            assertEq(otherPrenda.ownerOf(TOKEN), alice);
            assertEq(token.balanceOf(bob), PRICE);
            assertEq(token.balanceOf(alice), 0);
            assertEq(token.balanceOf(brand), 0);
            assertEq(token.balanceOf(treasury), 0);
            assertEq(otherMercado.bidOf(DESIGN, bob).price, PRICE);
            assertEq(otherMercado.bidCountOf(DESIGN), 1);
        }
    }

    /// @dev The money of a bidder the issuer blocked cannot move: the bid is still recorded but buys nothing.
    function test_RevertWhen_TheIssuerBlockedTheBidder() public {
        (BlocklistTokenMock token, Mercado otherMercado, Prenda otherPrenda) = _blocklistSetup();
        token.setBlocked(bob, true);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(BlocklistTokenMock.Blocked.selector, bob));
        otherMercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(otherPrenda.ownerOf(TOKEN), alice);
        assertEq(token.balanceOf(bob), PRICE);
    }

    /// @dev A known limit: if the issuer blocks this market, its sales stop. The way out is a new market module.
    function test_RevertWhen_TheIssuerBlockedTheMarket() public {
        (BlocklistTokenMock token, Mercado otherMercado, Prenda otherPrenda) = _blocklistSetup();
        token.setBlocked(address(otherMercado), true);

        vm.prank(alice);
        vm.expectRevert(abi.encodeWithSelector(BlocklistTokenMock.Blocked.selector, address(otherMercado)));
        otherMercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(otherPrenda.ownerOf(TOKEN), alice);
        assertEq(token.balanceOf(bob), PRICE);
    }
}

/// @notice The account that receives the share of the brand: who can change it, and what happens to sales.
contract MercadoRoyaltyRecipientTest is MercadoBidsSetup {
    address internal newBrand = makeAddr("new brand");

    /// @dev A sale of TOKEN from alice to bob at PRICE, through a listing.
    function _sale(uint256 tokenId) internal {
        _sell(alice, tokenId, DESIGN);
        _approveMercado(alice);
        vm.prank(alice);
        mercado.list(tokenId, PRICE, uint48(block.timestamp + MAX_DURATION));
        _fundAndApprove(bob, PRICE);
        vm.prank(bob);
        mercado.buy(tokenId, PRICE);
    }

    function test_BrandHandsItsShareOverToAnAccountThatAccepts() public {
        vm.expectEmit(address(mercado));
        emit Mercado.RoyaltyRecipientProposed(newBrand);
        vm.prank(brand);
        mercado.proposeRoyaltyRecipient(newBrand);
        assertEq(mercado.pendingRoyaltyRecipient(), newBrand);
        assertEq(mercado.royaltyRecipient(), brand);

        vm.expectEmit(address(mercado));
        emit Mercado.RoyaltyRecipientChanged(brand, newBrand);
        vm.prank(newBrand);
        mercado.acceptRoyaltyRecipient();
        assertEq(mercado.royaltyRecipient(), newBrand);
        assertEq(mercado.pendingRoyaltyRecipient(), address(0));

        _sale(TOKEN);
        assertEq(usdt.balanceOf(newBrand), ROYALTY);
        assertEq(usdt.balanceOf(brand), 0);
    }

    function test_NothingChangesUntilTheProposedAccountAccepts() public {
        vm.prank(brand);
        mercado.proposeRoyaltyRecipient(newBrand);

        _sale(TOKEN);

        assertEq(usdt.balanceOf(brand), ROYALTY);
        assertEq(usdt.balanceOf(newBrand), 0);
        assertEq(mercado.royaltyRecipient(), brand);
    }

    function test_ProposingTheZeroAddressWithdrawsTheProposal() public {
        vm.startPrank(brand);
        mercado.proposeRoyaltyRecipient(newBrand);
        vm.expectEmit(address(mercado));
        emit Mercado.RoyaltyRecipientProposed(address(0));
        mercado.proposeRoyaltyRecipient(address(0));
        vm.stopPrank();
        assertEq(mercado.pendingRoyaltyRecipient(), address(0));

        vm.prank(newBrand);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NotPendingRoyaltyRecipient.selector, newBrand));
        mercado.acceptRoyaltyRecipient();
        assertEq(mercado.royaltyRecipient(), brand);
    }

    function test_ANewProposalReplacesThePreviousOne() public {
        vm.startPrank(brand);
        mercado.proposeRoyaltyRecipient(stranger);
        mercado.proposeRoyaltyRecipient(newBrand);
        vm.stopPrank();

        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NotPendingRoyaltyRecipient.selector, stranger));
        mercado.acceptRoyaltyRecipient();
        vm.prank(newBrand);
        mercado.acceptRoyaltyRecipient();

        assertEq(mercado.royaltyRecipient(), newBrand);
    }

    /// @dev Nobody but the account that receives the share decides where it goes next: not the administration of
    /// the NFT contract, not the treasury, not anybody else.
    function test_RevertWhen_SomeoneElseProposesANewAccount() public {
        address[4] memory callers = [stranger, admin, treasury, alice];
        for (uint256 i = 0; i < callers.length; i++) {
            vm.prank(callers[i]);
            vm.expectRevert(abi.encodeWithSelector(Mercado.NotRoyaltyRecipient.selector, callers[i]));
            mercado.proposeRoyaltyRecipient(callers[i]);
        }
        assertEq(mercado.pendingRoyaltyRecipient(), address(0));
    }

    /// @dev Money sent to the market itself, to the NFT contract or to the payment token could never be taken out.
    /// @dev An account that was proposed and has not accepted yet decides nothing: it cannot point the proposal
    /// at somebody else, nor withdraw it.
    function test_RevertWhen_TheProposedAccountProposesBeforeAccepting() public {
        vm.prank(brand);
        mercado.proposeRoyaltyRecipient(newBrand);

        vm.startPrank(newBrand);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NotRoyaltyRecipient.selector, newBrand));
        mercado.proposeRoyaltyRecipient(stranger);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NotRoyaltyRecipient.selector, newBrand));
        mercado.proposeRoyaltyRecipient(address(0));
        vm.stopPrank();

        assertEq(mercado.pendingRoyaltyRecipient(), newBrand);
        assertEq(mercado.royaltyRecipient(), brand);
    }

    function test_RevertWhen_ProposingTheMarketTheNftContractOrThePaymentToken() public {
        vm.startPrank(brand);
        vm.expectRevert(abi.encodeWithSelector(Mercado.InvalidRoyaltyRecipient.selector, address(mercado)));
        mercado.proposeRoyaltyRecipient(address(mercado));
        vm.expectRevert(abi.encodeWithSelector(Mercado.InvalidRoyaltyRecipient.selector, address(prenda)));
        mercado.proposeRoyaltyRecipient(address(prenda));
        vm.expectRevert(abi.encodeWithSelector(Mercado.InvalidRoyaltyRecipient.selector, address(usdt)));
        mercado.proposeRoyaltyRecipient(address(usdt));
        vm.stopPrank();

        assertEq(mercado.pendingRoyaltyRecipient(), address(0));
    }

    function test_RevertWhen_SomeoneWhoWasNotProposedAccepts() public {
        vm.prank(brand);
        mercado.proposeRoyaltyRecipient(newBrand);

        address[3] memory callers = [stranger, admin, brand];
        for (uint256 i = 0; i < callers.length; i++) {
            vm.prank(callers[i]);
            vm.expectRevert(abi.encodeWithSelector(Mercado.NotPendingRoyaltyRecipient.selector, callers[i]));
            mercado.acceptRoyaltyRecipient();
        }
        assertEq(mercado.royaltyRecipient(), brand);
        assertEq(mercado.pendingRoyaltyRecipient(), newBrand);
    }

    function test_RevertWhen_AcceptingWithNoProposal() public {
        vm.prank(stranger);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NotPendingRoyaltyRecipient.selector, stranger));
        mercado.acceptRoyaltyRecipient();
    }

    function test_RevertWhen_AcceptingTheSameProposalTwice() public {
        vm.prank(brand);
        mercado.proposeRoyaltyRecipient(newBrand);
        vm.startPrank(newBrand);
        mercado.acceptRoyaltyRecipient();

        vm.expectRevert(abi.encodeWithSelector(Mercado.NotPendingRoyaltyRecipient.selector, newBrand));
        mercado.acceptRoyaltyRecipient();
        vm.stopPrank();
    }

    function test_TheNewAccountCanHandTheShareOverAndTheOldOneCannot() public {
        vm.prank(brand);
        mercado.proposeRoyaltyRecipient(newBrand);
        vm.prank(newBrand);
        mercado.acceptRoyaltyRecipient();

        vm.prank(brand);
        vm.expectRevert(abi.encodeWithSelector(Mercado.NotRoyaltyRecipient.selector, brand));
        mercado.proposeRoyaltyRecipient(brand);

        vm.prank(newBrand);
        mercado.proposeRoyaltyRecipient(brand);
        vm.prank(brand);
        mercado.acceptRoyaltyRecipient();
        assertEq(mercado.royaltyRecipient(), brand);
    }

    /// @dev The account can propose itself: accepting changes nothing and leaves no proposal behind.
    function test_ProposingTheSameAccountChangesNothing() public {
        vm.startPrank(brand);
        mercado.proposeRoyaltyRecipient(brand);
        mercado.acceptRoyaltyRecipient();
        vm.stopPrank();

        assertEq(mercado.royaltyRecipient(), brand);
        assertEq(mercado.pendingRoyaltyRecipient(), address(0));
    }

    function test_HandingTheShareOverWorksWhileSalesArePaused() public {
        vm.prank(admin);
        prenda.pause();

        vm.prank(brand);
        mercado.proposeRoyaltyRecipient(newBrand);
        vm.prank(newBrand);
        mercado.acceptRoyaltyRecipient();

        assertEq(mercado.royaltyRecipient(), newBrand);
    }

    /**
     * @dev A known limit and its way out. If the issuer of the payment token stops the account of the brand from
     * receiving, every sale on this market fails, because the brand cannot be paid. The brand hands its share
     * over to another account and sales work again, with nothing lost and no need for a new market.
     */
    function test_BrandThatCannotBePaidStopsSalesUntilItHandsItsShareOver() public {
        ReceiverBlocklistTokenMock token = new ReceiverBlocklistTokenMock();
        (Prenda otherPrenda, OpenMinterMock otherMinter, Mercado otherMercado) = _deployWith(token);
        otherMinter.mint(alice, TOKEN, Prenda.StorageTerms(0, 0, 0), DESIGN);
        vm.startPrank(alice);
        otherPrenda.setApprovalForAll(address(otherMercado), true);
        otherMercado.list(TOKEN, PRICE, uint48(start + MAX_DURATION));
        vm.stopPrank();
        token.mint(bob, PRICE);
        vm.prank(bob);
        token.approve(address(otherMercado), PRICE);
        token.setCannotReceive(brand, true);

        vm.prank(bob);
        vm.expectRevert(abi.encodeWithSelector(ReceiverBlocklistTokenMock.BlockedReceiver.selector, brand));
        otherMercado.buy(TOKEN, PRICE);
        assertEq(otherPrenda.ownerOf(TOKEN), alice);
        assertEq(token.balanceOf(bob), PRICE);
        assertEq(token.balanceOf(alice), 0);

        vm.prank(brand);
        otherMercado.proposeRoyaltyRecipient(newBrand);
        vm.prank(newBrand);
        otherMercado.acceptRoyaltyRecipient();

        vm.prank(bob);
        otherMercado.buy(TOKEN, PRICE);
        assertEq(otherPrenda.ownerOf(TOKEN), bob);
        assertEq(token.balanceOf(alice), PROCEEDS);
        assertEq(token.balanceOf(newBrand), ROYALTY);
        assertEq(token.balanceOf(treasury), FEE);
    }
}
