// SPDX-License-Identifier: MIT
pragma solidity 0.8.38;

import {Pausable} from "@openzeppelin/contracts/utils/Pausable.sol";
import {Mercado} from "./Mercado.sol";
import {Prenda} from "./Prenda.sol";
import {MercadoBidsSetup} from "./MercadoBids.t.sol";
import {OpenMarketMock} from "./mocks/OpenMarketMock.sol";

/**
 * @notice What anyone can read from the market without any other service: the bids made for a design, with whether
 * each one has the money behind it, and whether the listing of an NFT can be taken. Also how the list of a design
 * stays short: it holds a fixed number of bids, and once it is full a new bid takes the place of one worth less.
 */
contract MercadoBookTest is MercadoBidsSetup {
    bytes32 internal constant ORDER = keccak256("order 1");

    address internal dave = makeAddr("dave");

    /// @dev `seller` lists the NFT at PRICE for as long as allowed.
    function _list(address seller, uint256 tokenId) internal {
        vm.prank(seller);
        mercado.list(tokenId, PRICE, uint48(block.timestamp + MAX_DURATION));
    }

    /// @dev Alice holds TOKEN, approved the market for all her NFTs and listed TOKEN at PRICE.
    function _aliceLists() internal {
        _sellAndApprove(alice, TOKEN);
        _list(alice, TOKEN);
    }

    /// @dev The whole list of a design, in one page.
    function _bidsOf(bytes32 design) internal view returns (Mercado.ListedBid[] memory) {
        return mercado.bidsOf(design, 0, type(uint256).max);
    }

    /// @dev The position of `bidder` in the list of a design. Fails if the bidder is not there, or is there twice.
    function _find(Mercado.ListedBid[] memory page, address bidder) internal pure returns (Mercado.ListedBid memory found) {
        uint256 times;
        for (uint256 i = 0; i < page.length; i++) {
            if (page[i].bidder == bidder) {
                found = page[i];
                times += 1;
            }
        }
        assertEq(times, 1, "the bidder is not in the list exactly once");
    }

    function _assertListed(bytes32 design, address bidder, uint80 price, uint48 expiresAt, uint80 maxStorageFee) internal view {
        Mercado.ListedBid memory listed = _find(_bidsOf(design), bidder);
        assertEq(listed.price, price);
        assertEq(listed.expiresAt, expiresAt);
        assertEq(listed.maxStorageFee, maxStorageFee);
    }

    function _assertNotListed(bytes32 design, address bidder) internal view {
        Mercado.ListedBid[] memory page = _bidsOf(design);
        for (uint256 i = 0; i < page.length; i++) {
            assertTrue(page[i].bidder != bidder, "the bidder is still in the list");
        }
    }

    // ------------------------------------------------------------------------------------------------------------
    // The list of bids of a design
    // ------------------------------------------------------------------------------------------------------------

    function test_ListOfADesignStartsEmpty() public view {
        assertEq(mercado.bidCountOf(DESIGN), 0);
        assertEq(_bidsOf(DESIGN).length, 0);
    }

    function test_BidEntersTheListOfItsDesign() public {
        uint48 expiresAt = uint48(start + 7 days);
        vm.prank(bob);
        mercado.bid(DESIGN, PRICE, expiresAt, 4 * 10 ** 6, 0, type(uint256).max, 0);

        assertEq(mercado.bidCountOf(DESIGN), 1);
        Mercado.ListedBid[] memory page = _bidsOf(DESIGN);
        assertEq(page.length, 1);
        assertEq(page[0].bidder, bob);
        assertEq(page[0].price, PRICE);
        assertEq(page[0].expiresAt, expiresAt);
        assertEq(page[0].maxStorageFee, 4 * 10 ** 6);
        assertEq(page[0].firstTokenId, 0);
        assertEq(page[0].lastTokenId, type(uint256).max);
        // The list of another design does not know about it.
        assertEq(mercado.bidCountOf(OTHER_DESIGN), 0);
        assertEq(_bidsOf(OTHER_DESIGN).length, 0);
    }

    /// @dev Changing a bid changes what the list says and adds nothing to it.
    function test_BidAgainStaysOnceInTheListWithItsNewTerms() public {
        _bid(bob, PRICE);
        uint48 expiresAt = uint48(start + 1 days);
        vm.prank(bob);
        mercado.bid(DESIGN, 2 * PRICE, expiresAt, 1, 0, type(uint256).max, PRICE);

        assertEq(mercado.bidCountOf(DESIGN), 1);
        _assertListed(DESIGN, bob, 2 * PRICE, expiresAt, 1);
    }

    function test_EveryBidderOfADesignIsListed() public {
        uint48 expiresAt = uint48(start + MAX_DURATION);
        _bid(bob, PRICE);
        _bid(carol, PRICE + 1);
        _bid(dave, PRICE + 2);

        assertEq(mercado.bidCountOf(DESIGN), 3);
        assertEq(_bidsOf(DESIGN).length, 3);
        _assertListed(DESIGN, bob, PRICE, expiresAt, 0);
        _assertListed(DESIGN, carol, PRICE + 1, expiresAt, 0);
        _assertListed(DESIGN, dave, PRICE + 2, expiresAt, 0);
    }

    function test_BidsOfTwoDesignsAreListedApart() public {
        _bid(bob, PRICE);
        vm.prank(bob);
        mercado.bid(OTHER_DESIGN, 3 * PRICE, uint48(start + 2 days), 7, 0, type(uint256).max, 0);
        vm.prank(carol);
        mercado.bid(OTHER_DESIGN, 4 * PRICE, uint48(start + 3 days), 8, 0, type(uint256).max, 0);

        assertEq(mercado.bidCountOf(DESIGN), 1);
        assertEq(mercado.bidCountOf(OTHER_DESIGN), 2);
        _assertListed(DESIGN, bob, PRICE, uint48(start + MAX_DURATION), 0);
        _assertNotListed(DESIGN, carol);
        _assertListed(OTHER_DESIGN, bob, 3 * PRICE, uint48(start + 2 days), 7);
        _assertListed(OTHER_DESIGN, carol, 4 * PRICE, uint48(start + 3 days), 8);
    }

    function test_WithdrawnBidLeavesTheListAndTheOthersStay() public {
        _bid(bob, PRICE);
        _bid(carol, PRICE + 1);
        _bid(dave, PRICE + 2);

        vm.prank(bob);
        mercado.cancelBid(DESIGN);

        assertEq(mercado.bidCountOf(DESIGN), 2);
        assertEq(_bidsOf(DESIGN).length, 2);
        _assertNotListed(DESIGN, bob);
        _assertListed(DESIGN, carol, PRICE + 1, uint48(start + MAX_DURATION), 0);
        _assertListed(DESIGN, dave, PRICE + 2, uint48(start + MAX_DURATION), 0);
    }

    function test_TakenBidLeavesTheListAndTheOthersStay() public {
        _sellAndApprove(alice, TOKEN);
        _bid(carol, PRICE + 1);
        _fundAndBid(bob, PRICE);
        _bid(dave, PRICE + 2);

        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertEq(mercado.bidCountOf(DESIGN), 2);
        _assertNotListed(DESIGN, bob);
        _assertListed(DESIGN, carol, PRICE + 1, uint48(start + MAX_DURATION), 0);
        _assertListed(DESIGN, dave, PRICE + 2, uint48(start + MAX_DURATION), 0);
    }

    /// @dev A bid that was withdrawn and made again is in the list once.
    function test_BidMadeAgainAfterWithdrawingItIsListedOnce() public {
        _bid(bob, PRICE);
        vm.prank(bob);
        mercado.cancelBid(DESIGN);
        _bid(bob, PRICE + 5);

        assertEq(mercado.bidCountOf(DESIGN), 1);
        _assertListed(DESIGN, bob, PRICE + 5, uint48(start + MAX_DURATION), 0);
    }

    /// @dev A bid whose time ran out stays in the list, with the date that says so, until its bidder withdraws it
    /// or another bid takes its place.
    function test_BidThatRanOutStaysInTheListWithItsDate() public {
        uint48 expiresAt = uint48(start + 1 days);
        vm.prank(bob);
        mercado.bid(DESIGN, PRICE, expiresAt, 0, 0, type(uint256).max, 0);

        vm.warp(expiresAt + 1);

        assertEq(mercado.bidCountOf(DESIGN), 1);
        _assertListed(DESIGN, bob, PRICE, expiresAt, 0);
    }

    // ------------------------------------------------------------------------------------------------------------
    // Reading the list by pages
    // ------------------------------------------------------------------------------------------------------------

    /// @dev Five bidders, for the tests that read their list by pages.
    function _fiveBids() internal returns (address[5] memory bidders) {
        bidders = [bob, carol, dave, stranger, alice];
        for (uint256 i = 0; i < 5; i++) {
            _bid(bidders[i], PRICE + uint80(i));
        }
    }

    function test_PageHoldsAtMostAsManyBidsAsAsked() public {
        _fiveBids();

        assertEq(mercado.bidsOf(DESIGN, 0, 0).length, 0);
        assertEq(mercado.bidsOf(DESIGN, 0, 1).length, 1);
        assertEq(mercado.bidsOf(DESIGN, 0, 4).length, 4);
        assertEq(mercado.bidsOf(DESIGN, 0, 5).length, 5);
        assertEq(mercado.bidsOf(DESIGN, 0, 6).length, 5);
        assertEq(mercado.bidsOf(DESIGN, 3, 5).length, 2);
        assertEq(mercado.bidsOf(DESIGN, 4, 1).length, 1);
    }

    function test_PagePastTheEndOfTheListIsEmpty() public {
        _fiveBids();

        assertEq(mercado.bidsOf(DESIGN, 5, 1).length, 0);
        assertEq(mercado.bidsOf(DESIGN, 6, 10).length, 0);
        assertEq(mercado.bidsOf(DESIGN, type(uint256).max, 1).length, 0);
    }

    /// @dev The sum of a position and a count never fails, however large either is.
    function test_PageOfAnyLengthFromAnyPositionNeverFails() public {
        _fiveBids();

        assertEq(mercado.bidsOf(DESIGN, 0, type(uint256).max).length, 5);
        assertEq(mercado.bidsOf(DESIGN, 2, type(uint256).max).length, 3);
        assertEq(mercado.bidsOf(DESIGN, 2, type(uint256).max - 2).length, 3);
        assertEq(mercado.bidsOf(DESIGN, 2, type(uint256).max - 1).length, 3);
        assertEq(mercado.bidsOf(DESIGN, type(uint256).max, type(uint256).max).length, 0);
        assertEq(mercado.bidsOf(DESIGN, type(uint256).max - 1, 2).length, 0);
    }

    /// @dev Pages read one after the other hold every bid once, whatever their length.
    function testFuzz_PagesOneAfterTheOtherHoldEveryBidOnce(uint256 pageLength) public {
        pageLength = bound(pageLength, 1, 7);
        address[5] memory bidders = _fiveBids();

        uint256 seen;
        uint256 total;
        for (uint256 from = 0; from < 5; from += pageLength) {
            Mercado.ListedBid[] memory page = mercado.bidsOf(DESIGN, from, pageLength);
            assertEq(page.length, pageLength < 5 - from ? pageLength : 5 - from);
            for (uint256 i = 0; i < page.length; i++) {
                for (uint256 j = 0; j < 5; j++) {
                    if (page[i].bidder != bidders[j]) continue;
                    assertEq(seen & (1 << j), 0, "a bid is in two pages");
                    assertEq(page[i].price, PRICE + uint80(j));
                    seen |= 1 << j;
                }
                total += 1;
            }
        }
        assertEq(total, 5);
        assertEq(seen, 31);
    }

    // ------------------------------------------------------------------------------------------------------------
    // Whether a bid has the money behind it
    // ------------------------------------------------------------------------------------------------------------

    function _funded(address bidder) internal view returns (bool) {
        return _find(_bidsOf(DESIGN), bidder).funded;
    }

    function test_BidWithoutMoneyOrApprovalIsNotFunded() public {
        _bid(bob, PRICE);

        assertFalse(_funded(bob));
    }

    function test_BidIsFundedOnlyWithBothThePriceAndTheApproval() public {
        _bid(bob, PRICE);

        // The money without the approval.
        vm.prank(bob);
        usdt.mint(PRICE);
        assertFalse(_funded(bob));

        // Both.
        vm.prank(bob);
        usdt.approve(address(mercado), PRICE);
        assertTrue(_funded(bob));

        // The approval without the money.
        vm.prank(bob);
        usdt.transfer(carol, PRICE);
        assertFalse(_funded(bob));
    }

    function test_BidIsNotFundedOneUnitShortOfThePrice() public {
        _bid(bob, PRICE);
        vm.startPrank(bob);
        usdt.mint(PRICE - 1);
        usdt.approve(address(mercado), PRICE);
        assertFalse(_funded(bob));

        usdt.mint(1);
        assertTrue(_funded(bob));
        vm.stopPrank();
    }

    function test_BidIsNotFundedWithAnApprovalOneUnitShortOfThePrice() public {
        _bid(bob, PRICE);
        vm.startPrank(bob);
        usdt.mint(PRICE);
        usdt.approve(address(mercado), PRICE - 1);
        assertFalse(_funded(bob));

        usdt.approve(address(mercado), PRICE);
        assertTrue(_funded(bob));
        vm.stopPrank();
    }

    /// @dev Raising a bid over what the bidder has, or approved, leaves it without the money behind it.
    function test_RaisedBidIsFundedOnlyIfTheMoneyCoversTheNewPrice() public {
        _fundAndBid(bob, PRICE);
        assertTrue(_funded(bob));

        _bid(bob, PRICE + 1);
        assertFalse(_funded(bob));

        _bid(bob, PRICE - 1);
        assertTrue(_funded(bob));
    }

    /// @dev Each bid is judged with the wallet of its own bidder.
    function test_FundedIsToldBidByBid() public {
        _fundAndBid(bob, PRICE);
        _bid(carol, PRICE);
        _fundAndBid(dave, 2 * PRICE);

        assertTrue(_funded(bob));
        assertFalse(_funded(carol));
        assertTrue(_funded(dave));
    }

    /// @dev A bid for another design counts on the same wallet: each one is funded if the wallet covers it alone.
    function test_TwoBidsOfOneWalletAreEachFundedOnTheirOwn() public {
        _fundAndBid(bob, PRICE);
        vm.prank(bob);
        mercado.bid(OTHER_DESIGN, PRICE + 1, uint48(start + 1 days), 0, 0, type(uint256).max, 0);

        assertTrue(_funded(bob));
        assertFalse(_find(_bidsOf(OTHER_DESIGN), bob).funded);
    }

    /// @dev What "funded" promises: a holder who approved the market can take the bid exactly when it says so.
    function testFuzz_BidCanBeTakenExactlyWhenItIsFunded(uint80 price, uint256 balance, uint256 allowance) public {
        // The test token mints 10,000 at most in one call: the price is at most half of that.
        price = uint80(bound(price, MIN_PRICE, 5_000 * 10 ** 6));
        balance = bound(balance, 0, 2 * uint256(price));
        allowance = bound(allowance, 0, 2 * uint256(price));
        _sellAndApprove(alice, TOKEN);
        vm.startPrank(bob);
        if (balance > 0) usdt.mint(balance);
        usdt.approve(address(mercado), allowance);
        vm.stopPrank();
        _bid(bob, price);

        bool funded = _funded(bob);
        assertEq(funded, balance >= price && allowance >= price);

        vm.prank(alice);
        try mercado.acceptBid(TOKEN, bob, price) {
            assertTrue(funded, "a bid that is not funded was taken");
            assertEq(prenda.ownerOf(TOKEN), bob);
        } catch {
            assertFalse(funded, "a funded bid could not be taken");
            assertEq(prenda.ownerOf(TOKEN), alice);
        }
    }

    // ------------------------------------------------------------------------------------------------------------
    // A full list: a new bid takes the place of one worth less, and the market picks which
    // ------------------------------------------------------------------------------------------------------------

    uint256 internal constant MAX_BIDS = 100;
    address internal newcomer = makeAddr("newcomer");

    /// @dev One of the hundred accounts that fill the list of the design.
    function _filler(uint256 i) internal pure returns (address) {
        return address(uint160(0xF1110000 + i));
    }

    /// @dev Fills the list of the design: a hundred accounts bid, the first PRICE and each one a unit more than
    /// the one before, for as long as allowed. With `funded`, each has its price and approved the market for it.
    function _fillList(bool funded) internal {
        for (uint256 i = 0; i < MAX_BIDS; i++) {
            uint80 price = PRICE + uint80(i);
            if (funded) _fundAndApprove(_filler(i), price);
            _bid(_filler(i), price);
        }
        assertEq(mercado.bidCountOf(DESIGN), MAX_BIDS);
    }

    /// @dev The newcomer, who has no bid for the design, bids `price` for it.
    function _newcomerBids(uint80 price) internal {
        vm.prank(newcomer);
        mercado.bid(DESIGN, price, uint48(block.timestamp + MAX_DURATION), 0, 0, type(uint256).max, 0);
    }

    /// @dev The newcomer is in the list with `price` and `replaced` is out of it; everybody else kept their bid.
    function _assertTookThePlace(address replaced, uint80 price) internal view {
        assertEq(mercado.bidCountOf(DESIGN), MAX_BIDS);
        _assertNoBid(DESIGN, replaced);
        _assertNotListed(DESIGN, replaced);
        assertEq(_find(_bidsOf(DESIGN), newcomer).price, price);
        for (uint256 i = 0; i < MAX_BIDS; i++) {
            if (_filler(i) != replaced) assertEq(mercado.bidOf(DESIGN, _filler(i)).price, PRICE + uint80(i));
        }
    }

    function _assertListUntouched() internal view {
        assertEq(mercado.bidCountOf(DESIGN), MAX_BIDS);
        _assertNoBid(DESIGN, newcomer);
        _assertNotListed(DESIGN, newcomer);
        for (uint256 i = 0; i < MAX_BIDS; i++) {
            assertEq(mercado.bidOf(DESIGN, _filler(i)).price, PRICE + uint80(i));
        }
    }

    function test_ListOfADesignHoldsAHundredBids() public {
        assertEq(mercado.MAX_BIDS_PER_DESIGN(), MAX_BIDS);
        _fillList(false);

        assertEq(mercado.bidsOf(DESIGN, 0, MAX_BIDS).length, MAX_BIDS);
        assertEq(_bidsOf(DESIGN).length, MAX_BIDS);
    }

    /// @dev While the list has room a bid needs no money behind it to enter, and nobody loses a place.
    function test_ListWithOnePlaceLeftTakesABidWithoutTheMoneyBehindIt() public {
        for (uint256 i = 0; i < MAX_BIDS - 1; i++) {
            _fundAndBid(_filler(i), PRICE + uint80(i));
        }

        _newcomerBids(MIN_PRICE);

        assertEq(mercado.bidCountOf(DESIGN), MAX_BIDS);
        assertEq(mercado.bidOf(DESIGN, newcomer).price, MIN_PRICE);
        for (uint256 i = 0; i < MAX_BIDS - 1; i++) {
            assertEq(mercado.bidOf(DESIGN, _filler(i)).price, PRICE + uint80(i));
        }
    }

    /// @dev A full list only lets in a bid that has its money at that moment, even when every bid in the list is
    /// worth nothing: a price that cannot be paid moves nobody.
    function test_RevertWhen_TheListIsFullAndTheNewBidHasNoMoneyBehindIt() public {
        _fillList(false);

        // Neither the money nor the approval.
        vm.prank(newcomer);
        vm.expectRevert(abi.encodeWithSelector(Mercado.BidNotFunded.selector, DESIGN, newcomer));
        mercado.bid(DESIGN, 10 * PRICE, uint48(start + 1 days), 0, 0, type(uint256).max, 0);

        // The money without the approval.
        vm.prank(newcomer);
        usdt.mint(10 * PRICE);
        vm.prank(newcomer);
        vm.expectRevert(abi.encodeWithSelector(Mercado.BidNotFunded.selector, DESIGN, newcomer));
        mercado.bid(DESIGN, 10 * PRICE, uint48(start + 1 days), 0, 0, type(uint256).max, 0);

        // The approval with one unit less than the price in the wallet.
        vm.startPrank(newcomer);
        usdt.approve(address(mercado), 10 * PRICE);
        usdt.transfer(stranger, 1);
        vm.expectRevert(abi.encodeWithSelector(Mercado.BidNotFunded.selector, DESIGN, newcomer));
        mercado.bid(DESIGN, 10 * PRICE, uint48(start + 1 days), 0, 0, type(uint256).max, 0);

        // The money with an approval one unit short.
        usdt.mint(1);
        usdt.approve(address(mercado), 10 * PRICE - 1);
        vm.expectRevert(abi.encodeWithSelector(Mercado.BidNotFunded.selector, DESIGN, newcomer));
        mercado.bid(DESIGN, 10 * PRICE, uint48(start + 1 days), 0, 0, type(uint256).max, 0);
        vm.stopPrank();

        _assertListUntouched();
    }

    /// @dev A bid without the money behind it cannot be taken, so it gives its place to any bid that can, even a
    /// lower one. With every bid of the list in that state, the first of the list goes.
    function test_FundedBidTakesThePlaceOfOneWithoutTheMoneyBehindIt() public {
        _fillList(false);
        _fundAndApprove(newcomer, MIN_PRICE);

        vm.expectEmit(address(mercado));
        emit Mercado.BidReplaced(DESIGN, _filler(0), newcomer);
        vm.expectEmit(address(mercado));
        emit Mercado.BidPlaced(DESIGN, newcomer, MIN_PRICE, uint48(start + MAX_DURATION), 0, 0, type(uint256).max);
        _newcomerBids(MIN_PRICE);

        _assertTookThePlace(_filler(0), MIN_PRICE);
    }

    /// @dev Having the price is not enough: without the approval for it the bid cannot be taken either. The one
    /// bid of the list in that state goes, wherever it is and whatever its price.
    function test_BidTakesThePlaceOfOneWhoseBidderDidNotApproveThePrice() public {
        _fillList(true);
        address replaced = _filler(7);
        vm.prank(replaced);
        usdt.approve(address(mercado), PRICE + 7 - 1);
        _fundAndApprove(newcomer, MIN_PRICE);

        _newcomerBids(MIN_PRICE);

        _assertTookThePlace(replaced, MIN_PRICE);
    }

    function test_BidTakesThePlaceOfOneWhoseBidderNoLongerHasThePrice() public {
        _fillList(true);
        address replaced = _filler(93);
        vm.prank(replaced);
        usdt.transfer(stranger, 1);
        _fundAndApprove(newcomer, MIN_PRICE);

        _newcomerBids(MIN_PRICE);

        _assertTookThePlace(replaced, MIN_PRICE);
    }

    /// @dev A bid whose time ran out gives its place to any bid that can be taken, even with its money still
    /// behind it; until its last second it keeps it.
    function test_BidTakesThePlaceOfOneThatRanOut() public {
        for (uint256 i = 0; i < MAX_BIDS; i++) {
            _fundAndApprove(_filler(i), PRICE + uint80(i));
            vm.prank(_filler(i));
            // The one in the middle of the list lasts a day; the others, as long as allowed.
            mercado.bid(DESIGN, PRICE + uint80(i), uint48(start + (i == 50 ? 1 days : MAX_DURATION)), 0, 0, type(uint256).max, 0);
        }
        _fundAndApprove(newcomer, MIN_PRICE);

        // At its last second that bid can still be taken: every bid of the list can, and the new one is not higher
        // than the lowest of them.
        vm.warp(start + 1 days);
        vm.prank(newcomer);
        vm.expectRevert(abi.encodeWithSelector(Mercado.BidListFull.selector, DESIGN, PRICE));
        mercado.bid(DESIGN, MIN_PRICE, uint48(block.timestamp + 1 days), 0, 0, type(uint256).max, 0);

        vm.warp(start + 1 days + 1);
        _newcomerBids(MIN_PRICE);

        _assertTookThePlace(_filler(50), MIN_PRICE);
    }

    /// @dev With every bid of the list able to be taken, the lowest gives its place to a higher one.
    function test_FundedBidTakesThePlaceOfTheLowestFundedOne() public {
        _fillList(true);
        address lowest = _filler(0);
        _fundAndApprove(newcomer, PRICE + 1);

        vm.expectEmit(address(mercado));
        emit Mercado.BidReplaced(DESIGN, lowest, newcomer);
        _newcomerBids(PRICE + 1);

        _assertTookThePlace(lowest, PRICE + 1);
        // Nothing of the one that lost its place moved.
        assertEq(usdt.balanceOf(lowest), PRICE);
        assertEq(usdt.allowance(lowest, address(mercado)), PRICE);
    }

    /// @dev The lowest bid is found wherever it is in the list: here it is the last one, then one in the middle.
    function test_LowestBidGivesWayWhereverItIsInTheList() public {
        uint256[2] memory positions = [MAX_BIDS - 1, uint256(37)];
        for (uint256 round = 0; round < positions.length; round++) {
            bytes32 design = keccak256(abi.encode("design of round", round));
            for (uint256 i = 0; i < MAX_BIDS; i++) {
                // Everybody bids 2 x PRICE or more, except the one at the chosen position, who bids PRICE.
                uint80 price = i == positions[round] ? PRICE : 2 * PRICE + uint80(i);
                address filler = address(uint160(0xF2220000 + 1000 * round + i));
                _fundAndApprove(filler, price);
                vm.prank(filler);
                mercado.bid(design, price, uint48(start + 1 days), 0, 0, type(uint256).max, 0);
            }
            address lowest = address(uint160(0xF2220000 + 1000 * round + positions[round]));
            _fundAndApprove(newcomer, 2 * PRICE);

            vm.expectEmit(address(mercado));
            emit Mercado.BidReplaced(design, lowest, newcomer);
            vm.prank(newcomer);
            mercado.bid(design, PRICE + 1, uint48(start + 1 days), 0, 0, type(uint256).max, 0);

            assertEq(mercado.bidCountOf(design), MAX_BIDS);
            assertEq(mercado.bidOf(design, lowest).price, 0);
            assertEq(mercado.bidOf(design, newcomer).price, PRICE + 1);
        }
    }

    /// @dev When several bids share the lowest price, the one at the earliest place in the list gives way. Places
    /// change as bids leave the list, so it is not always the one that entered first.
    function test_AmongBidsAtTheLowestPriceTheFirstOfTheListGivesWay() public {
        for (uint256 i = 0; i < MAX_BIDS; i++) {
            // Three bids at PRICE, at positions 5, 20 and 70; everybody else bids more.
            uint80 price = i == 5 || i == 20 || i == 70 ? PRICE : 2 * PRICE + uint80(i);
            _fundAndApprove(_filler(i), price);
            _bid(_filler(i), price);
        }
        _fundAndApprove(newcomer, PRICE + 1);

        vm.expectEmit(address(mercado));
        emit Mercado.BidReplaced(DESIGN, _filler(5), newcomer);
        _newcomerBids(PRICE + 1);

        _assertNoBid(DESIGN, _filler(5));
        assertEq(mercado.bidOf(DESIGN, _filler(20)).price, PRICE);
        assertEq(mercado.bidOf(DESIGN, _filler(70)).price, PRICE);
        assertEq(mercado.bidCountOf(DESIGN), MAX_BIDS);
    }

    function test_RevertWhen_ABidForAFullListDoesNotBeatTheLowestOne() public {
        _fillList(true);
        _fundAndApprove(newcomer, PRICE);

        // The same price as the lowest.
        vm.prank(newcomer);
        vm.expectRevert(abi.encodeWithSelector(Mercado.BidListFull.selector, DESIGN, PRICE));
        mercado.bid(DESIGN, PRICE, uint48(start + 1 days), 0, 0, type(uint256).max, 0);
        // A lower one.
        vm.prank(newcomer);
        vm.expectRevert(abi.encodeWithSelector(Mercado.BidListFull.selector, DESIGN, PRICE));
        mercado.bid(DESIGN, PRICE - 1, uint48(start + 1 days), 0, 0, type(uint256).max, 0);

        _assertListUntouched();
    }

    /// @dev Nobody picks which bid loses its place. A bid that cannot be taken goes before any that can: with
    /// one such bid in the list, the highest price in the world moves only that one, and the lowest bid stays.
    function test_BidThatCannotBeTakenGoesBeforeTheLowestOneThatCan() public {
        _fillList(true);
        address broke = _filler(50);
        vm.prank(broke);
        usdt.transfer(stranger, 1);
        _fundAndApprove(newcomer, 10 * PRICE);

        vm.expectEmit(address(mercado));
        emit Mercado.BidReplaced(DESIGN, broke, newcomer);
        _newcomerBids(10 * PRICE);

        _assertTookThePlace(broke, 10 * PRICE);
        assertEq(mercado.bidOf(DESIGN, _filler(0)).price, PRICE, "the lowest bid that can be taken kept its place");
    }

    /// @dev What somebody with money could do if the caller picked: bid above the best bid, push it out, withdraw,
    /// and leave a low bid as the best one. Here the one pushed out is the lowest, and the best bid stays.
    function test_HighBidCannotPushOutTheBestBidOfAFullList() public {
        _fillList(true);
        address best = _filler(MAX_BIDS - 1);
        _fundAndApprove(newcomer, 10 * PRICE);

        _newcomerBids(10 * PRICE);
        vm.prank(newcomer);
        mercado.cancelBid(DESIGN);

        assertEq(mercado.bidOf(DESIGN, best).price, PRICE + uint80(MAX_BIDS - 1));
        _assertNoBid(DESIGN, _filler(0));
        assertEq(mercado.bidCountOf(DESIGN), MAX_BIDS - 1);
    }

    /// @dev The price of staying out of escrow: a bid whose bidder spent the approval somewhere else is, for the
    /// market, a bid that cannot be taken, and on a full list it is the first to go, even if it is the highest.
    function test_HighestBidLosesItsPlaceInAFullListOnceItsApprovalIsGone() public {
        _fillList(true);
        address best = _filler(MAX_BIDS - 1);
        vm.prank(best);
        usdt.approve(address(mercado), 0);
        _fundAndApprove(newcomer, MIN_PRICE);

        _newcomerBids(MIN_PRICE);

        _assertTookThePlace(best, MIN_PRICE);
    }

    /// @dev Somebody who is in the list changes their bid in place, full or not, with or without the money, and
    /// nobody loses a place.
    function test_BidderInAFullListChangesTheirBidWithoutTakingAnybodysPlace() public {
        _fillList(false);
        address bidder = _filler(3);

        vm.prank(bidder);
        mercado.bid(DESIGN, 5 * PRICE, uint48(start + 1 days), 9, 4, 8, PRICE + 3);

        assertEq(mercado.bidCountOf(DESIGN), MAX_BIDS);
        _assertBid(DESIGN, bidder, 5 * PRICE, uint48(start + 1 days), 9);
        for (uint256 i = 0; i < MAX_BIDS; i++) {
            if (i != 3) assertEq(mercado.bidOf(DESIGN, _filler(i)).price, PRICE + uint80(i));
        }
    }

    function test_FullListOfOneDesignDoesNotStopBidsForAnother() public {
        _fillList(false);

        vm.prank(newcomer);
        mercado.bid(OTHER_DESIGN, PRICE, uint48(start + 1 days), 0, 0, type(uint256).max, 0);

        assertEq(mercado.bidCountOf(OTHER_DESIGN), 1);
        assertEq(mercado.bidCountOf(DESIGN), MAX_BIDS);
    }

    /// @dev A bid that is withdrawn or taken leaves a place that the next bid takes, money or no money.
    function test_WithdrawnOrTakenBidLeavesAPlaceInAFullList() public {
        _fillList(true);
        _sellAndApprove(alice, TOKEN);

        vm.prank(_filler(10));
        mercado.cancelBid(DESIGN);
        _newcomerBids(MIN_PRICE);
        assertEq(mercado.bidCountOf(DESIGN), MAX_BIDS);

        vm.prank(alice);
        mercado.acceptBid(TOKEN, _filler(99), PRICE + 99);
        assertEq(mercado.bidCountOf(DESIGN), MAX_BIDS - 1);
        _bid(bob, MIN_PRICE);
        assertEq(mercado.bidCountOf(DESIGN), MAX_BIDS);
    }

    /// @dev Losing a place is not a ban: whoever lost it bids again, and the lowest bid left gives way.
    function test_BidderWhoLostTheirPlaceBidsAgain() public {
        _fillList(true);
        address lowest = _filler(0);
        _fundAndApprove(newcomer, 2 * PRICE);
        _newcomerBids(2 * PRICE);
        _assertNoBid(DESIGN, lowest);

        // The lowest bid left is the second filler's: the one who lost the place outbids it.
        vm.startPrank(lowest);
        usdt.mint(2);
        usdt.approve(address(mercado), PRICE + 2);
        mercado.bid(DESIGN, PRICE + 2, uint48(start + 1 days), 0, 0, type(uint256).max, 0);
        vm.stopPrank();

        assertEq(mercado.bidCountOf(DESIGN), MAX_BIDS);
        assertEq(mercado.bidOf(DESIGN, lowest).price, PRICE + 2);
        _assertNoBid(DESIGN, _filler(1));
    }

    /// @dev The bid that took a place can be taken like any other.
    function test_BidThatTookAPlaceCanBeTaken() public {
        _fillList(false);
        _sellAndApprove(alice, TOKEN);
        _fundAndApprove(newcomer, PRICE);
        _newcomerBids(PRICE);

        vm.prank(alice);
        mercado.acceptBid(TOKEN, newcomer, PRICE);

        assertEq(prenda.ownerOf(TOKEN), newcomer);
        assertEq(usdt.balanceOf(alice), PROCEEDS);
        assertEq(mercado.bidCountOf(DESIGN), MAX_BIDS - 1);
    }

    /// @dev Whatever is tried against a full list, it keeps a hundred bids and gives way by the rule: nothing
    /// without the money; then the one bid that cannot be taken, if there is one; then the lowest, to a higher bid.
    function testFuzz_FullListGivesWayByTheRule(uint80 price, uint8 picked, uint8 state, bool newcomerFunded) public {
        price = uint80(bound(price, MIN_PRICE, 4_000 * 10 ** 6));
        _fillList(true);
        // One bid of the list may be unable to be taken: its bidder lacks a unit of the price, or of the approval.
        address broken = _filler(picked % MAX_BIDS);
        state = state % 3;
        if (state == 1) {
            vm.prank(broken);
            usdt.transfer(stranger, 1);
        } else if (state == 2) {
            vm.prank(broken);
            usdt.approve(address(mercado), PRICE + (picked % MAX_BIDS) - 1);
        }
        if (newcomerFunded) _fundAndApprove(newcomer, price);

        address leaves = state != 0 ? broken : _filler(0);
        bool entersTheList = newcomerFunded && (state != 0 || price > PRICE);
        vm.prank(newcomer);
        if (!newcomerFunded) {
            vm.expectRevert(abi.encodeWithSelector(Mercado.BidNotFunded.selector, DESIGN, newcomer));
        } else if (!entersTheList) {
            vm.expectRevert(abi.encodeWithSelector(Mercado.BidListFull.selector, DESIGN, PRICE));
        }
        mercado.bid(DESIGN, price, uint48(start + 1 days), 0, 0, type(uint256).max, 0);

        assertEq(mercado.bidCountOf(DESIGN), MAX_BIDS);
        assertEq(mercado.bidOf(DESIGN, newcomer).price, entersTheList ? price : 0);
        for (uint256 i = 0; i < MAX_BIDS; i++) {
            bool left = entersTheList && _filler(i) == leaves;
            assertEq(mercado.bidOf(DESIGN, _filler(i)).price, left ? 0 : PRICE + uint80(i));
        }
    }

    // ------------------------------------------------------------------------------------------------------------
    // Whether the listing of an NFT can be taken
    // ------------------------------------------------------------------------------------------------------------

    function test_NothingIsLiveWithoutAListing() public {
        _sellAndApprove(alice, TOKEN);

        assertFalse(mercado.isListingLive(TOKEN));
        // Nor for a number that never had an NFT: the question does not fail.
        assertFalse(mercado.isListingLive(999));
    }

    function test_ListingIsLiveFromTheMomentItIsMadeUntilItsLastSecond() public {
        _sellAndApprove(alice, TOKEN);
        uint48 expiresAt = uint48(start + 7 days);
        vm.prank(alice);
        mercado.list(TOKEN, PRICE, expiresAt);
        assertTrue(mercado.isListingLive(TOKEN));

        vm.warp(expiresAt);
        assertTrue(mercado.isListingLive(TOKEN));

        vm.warp(expiresAt + 1);
        assertFalse(mercado.isListingLive(TOKEN));
        // The listing is still recorded: it is the question that says it cannot be taken.
        assertEq(mercado.listingOf(TOKEN).seller, alice);
    }

    /// @dev What "live" promises: a buyer with the price can take the listing, here at its last second.
    function test_LiveListingCanBeBought() public {
        _aliceLists();
        _fundAndApprove(bob, PRICE);
        vm.warp(start + MAX_DURATION);
        assertTrue(mercado.isListingLive(TOKEN));

        vm.prank(bob);
        mercado.buy(TOKEN, PRICE);

        assertEq(prenda.ownerOf(TOKEN), bob);
        assertFalse(mercado.isListingLive(TOKEN));
    }

    function test_ListingUnderTheApprovalOfOneNftIsLive() public {
        _sell(alice, TOKEN, DESIGN);
        vm.prank(alice);
        prenda.approve(address(mercado), TOKEN);
        _list(alice, TOKEN);

        assertTrue(mercado.isListingLive(TOKEN));
    }

    function test_ListingIsNotLiveOnceWithdrawn() public {
        _aliceLists();

        vm.prank(alice);
        mercado.cancel(TOKEN);

        assertFalse(mercado.isListingLive(TOKEN));
    }

    function test_ListingIsNotLiveOnceItsSellerTookABidWithThatNft() public {
        _aliceLists();
        _fundAndBid(bob, PRICE);

        vm.prank(alice);
        mercado.acceptBid(TOKEN, bob, PRICE);

        assertFalse(mercado.isListingLive(TOKEN));
    }

    /// @dev The NFT left through another market and came back to the seller: the listing is still recorded, with
    /// the seller holding the NFT and approving the market, and it cannot be taken.
    function test_ListingIsNotLiveOnceTheNftLeftEvenIfItCameBack() public {
        _aliceLists();
        OpenMarketMock otherMarket = new OpenMarketMock(prenda);
        vm.prank(admin);
        prenda.authorizeMarket(address(otherMarket));
        vm.prank(alice);
        prenda.setApprovalForAll(address(otherMarket), true);
        vm.prank(dave);
        prenda.setApprovalForAll(address(otherMarket), true);

        otherMarket.move(alice, dave, TOKEN);
        assertFalse(mercado.isListingLive(TOKEN));

        otherMarket.move(dave, alice, TOKEN);
        assertEq(prenda.ownerOf(TOKEN), alice);
        assertTrue(prenda.isApprovedForAll(alice, address(mercado)));
        assertEq(mercado.listingOf(TOKEN).seller, alice);
        assertFalse(mercado.isListingLive(TOKEN));
    }

    function test_ListingIsNotLiveOnceTheSellerTookTheApprovalBackEvenIfGivenAgain() public {
        _aliceLists();

        vm.prank(alice);
        prenda.setApprovalForAll(address(mercado), false);
        assertFalse(mercado.isListingLive(TOKEN));

        vm.prank(alice);
        prenda.setApprovalForAll(address(mercado), true);
        assertFalse(mercado.isListingLive(TOKEN));
    }

    function test_ListingIsNotLiveOnceTheApprovalOfTheNftWasTakenBackEvenIfGivenAgain() public {
        _sell(alice, TOKEN, DESIGN);
        vm.startPrank(alice);
        prenda.approve(address(mercado), TOKEN);
        mercado.list(TOKEN, PRICE, uint48(start + MAX_DURATION));

        prenda.approve(address(0), TOKEN);
        assertFalse(mercado.isListingLive(TOKEN));

        prenda.approve(address(mercado), TOKEN);
        vm.stopPrank();
        assertFalse(mercado.isListingLive(TOKEN));
    }

    /// @dev Taking back the approval of another NFT, or one that was never given, leaves the listing live.
    function test_ListingStaysLiveWhenOtherApprovalsAreTakenBack() public {
        _aliceLists();
        _sell(alice, TWIN, DESIGN);
        vm.startPrank(alice);
        prenda.approve(address(mercado), TWIN);
        prenda.approve(address(0), TWIN);
        vm.stopPrank();
        vm.prank(bob);
        prenda.setApprovalForAll(address(mercado), false);

        assertTrue(mercado.isListingLive(TOKEN));
    }

    function test_ListingIsNotLiveOnAMarketThatWasDisabled() public {
        _aliceLists();

        vm.prank(admin);
        prenda.disableMarket(address(mercado));

        assertFalse(mercado.isListingLive(TOKEN));
    }

    /// @dev Asking who holds a claimed garment fails in the NFT contract; the question here answers no.
    function test_ListingOfAClaimedGarmentIsNotLiveAndTheQuestionDoesNotFail() public {
        _aliceLists();

        vm.prank(alice);
        prenda.claim(TOKEN, 0, ORDER);

        assertFalse(mercado.isListingLive(TOKEN));
        assertEq(mercado.listingOf(TOKEN).seller, alice);
    }

    /// @dev The pause stops every sale and leaves the listings as they are: the question does not look at it.
    function test_ListingStaysLiveDuringAPauseThoughNobodyCanBuy() public {
        _aliceLists();
        _fundAndApprove(bob, PRICE);
        vm.prank(admin);
        prenda.pause();

        assertTrue(mercado.isListingLive(TOKEN));
        vm.prank(bob);
        vm.expectRevert(Pausable.EnforcedPause.selector);
        mercado.buy(TOKEN, PRICE);

        vm.prank(admin);
        prenda.unpause();
        assertTrue(mercado.isListingLive(TOKEN));
        vm.prank(bob);
        mercado.buy(TOKEN, PRICE);
        assertEq(prenda.ownerOf(TOKEN), bob);
    }

    /// @dev The buyer's listing is another listing: the one of the previous holder is not live in the new hands.
    function test_ListingOfThePreviousHolderIsNotLiveForTheNewOne() public {
        _aliceLists();
        _fundAndApprove(bob, PRICE);
        vm.prank(bob);
        mercado.buy(TOKEN, PRICE);
        assertFalse(mercado.isListingLive(TOKEN));

        _approveMercado(bob);
        _list(bob, TOKEN);
        assertTrue(mercado.isListingLive(TOKEN));
        assertEq(mercado.listingOf(TOKEN).seller, bob);
    }
}
