// SPDX-License-Identifier: MIT
pragma solidity 0.8.38;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Mercado} from "../Mercado.sol";
import {Venta} from "../Venta.sol";
import {IPaymentCallback} from "./PaymentTokenMocks.sol";

// Test helpers: buyers that are contracts and try to cheat when the payment token calls them back in the middle of
// a purchase. Never deploy them to a real network.

/// @notice Buys a garment in the first sale and, from inside the payment, tries to buy a second time.
contract ReentrantSaleBuyerMock is IPaymentCallback {
    Venta public immutable venta;

    uint32 public dropId;
    uint256 public secondTokenId;
    uint256 public secondPrice;
    bytes32[] public secondProof;

    bool public callbackRan;
    bool public secondPurchaseWorked;

    constructor(Venta venta_) {
        venta = venta_;
    }

    function buy(
        IERC20 paymentToken,
        uint256 tokenId,
        uint32 dropId_,
        uint256 price,
        bytes32[] calldata proof,
        uint256 secondTokenId_,
        uint256 secondPrice_
    ) external {
        dropId = dropId_;
        secondTokenId = secondTokenId_;
        secondPrice = secondPrice_;
        secondProof = proof;
        paymentToken.approve(address(venta), price + secondPrice_);
        venta.buy(tokenId, dropId_, price, proof);
    }

    function onPayment() external {
        if (callbackRan) return;
        callbackRan = true;
        try venta.buy(secondTokenId, dropId, secondPrice, secondProof) {
            secondPurchaseWorked = true;
        } catch {}
    }
}

/// @notice Buys an NFT on the market and, from inside the payment, tries to buy the same offer again.
contract ReentrantMarketBuyerMock is IPaymentCallback {
    Mercado public immutable mercado;

    uint256 public tokenId;
    uint256 public price;

    bool public callbackRan;
    bool public secondPurchaseWorked;

    constructor(Mercado mercado_) {
        mercado = mercado_;
    }

    function buy(IERC20 paymentToken, uint256 tokenId_, uint256 price_) external {
        tokenId = tokenId_;
        price = price_;
        paymentToken.approve(address(mercado), 2 * price_);
        mercado.buy(tokenId_, price_);
    }

    function onPayment() external {
        if (callbackRan) return;
        callbackRan = true;
        try mercado.buy(tokenId, price) {
            secondPurchaseWorked = true;
        } catch {}
    }
}

/**
 * @notice Bids for a design and, from inside the payment of its bid, tries to withdraw the bid it is paying for
 * and makes a new one for the same design.
 */
contract ReentrantBidderMock is IPaymentCallback {
    Mercado public immutable mercado;

    bytes32 public design;
    uint80 public price;

    bool public callbackRan;
    bool public withdrawalWorked;
    bytes public withdrawalError;
    bool public newBidWorked;

    constructor(Mercado mercado_) {
        mercado = mercado_;
    }

    function bid(IERC20 paymentToken, bytes32 design_, uint80 price_, uint48 expiresAt) external {
        design = design_;
        price = price_;
        paymentToken.approve(address(mercado), 2 * uint256(price_));
        mercado.bid(design_, price_, expiresAt, 0, 0, type(uint256).max, 0);
    }

    function onPayment() external {
        if (callbackRan) return;
        callbackRan = true;
        try mercado.cancelBid(design) {
            withdrawalWorked = true;
        } catch (bytes memory reason) {
            withdrawalError = reason;
        }
        try mercado.bid(design, price, uint48(block.timestamp + 1 days), 0, 0, type(uint256).max, 0) {
            newBidWorked = true;
        } catch {}
    }
}
