// SPDX-License-Identifier: MIT
pragma solidity 0.8.38;

import {IERC20} from "@openzeppelin/contracts/token/ERC20/IERC20.sol";
import {Mercado} from "../Mercado.sol";
import {Prenda} from "../Prenda.sol";
import {Venta} from "../Venta.sol";
import {OpenMarketMock} from "./OpenMarketMock.sol";
import {ITransferHook} from "./PaymentTokenMocks.sol";

// Test helpers: a seller, a buyer and a treasury that are contracts and try everything they can when the payment
// token hands them control in the middle of a purchase (see HookTokenMock). Never deploy them to a real network.

/// @notice Offers an NFT on the market and, while it is being paid for it, does one thing of its choice.
contract SellerAttackerMock is ITransferHook {
    enum Action {
        None,
        Claim,
        Relist,
        Revoke,
        MoveAway,
        MoveAwayAndBack,
        Cancel
    }

    Prenda public immutable prenda;
    Mercado public immutable mercado;
    OpenMarketMock public immutable otherMarket;
    address public immutable accomplice;

    uint256 public tokenId;
    Action public action;
    uint8 public phase;

    bool public hookRan;
    bool public actionWorked;
    bytes public actionError;
    address public holderSeenInHook;
    uint256 public balanceSeenInHook;

    constructor(Prenda prenda_, Mercado mercado_, OpenMarketMock otherMarket_, address accomplice_) {
        prenda = prenda_;
        mercado = mercado_;
        otherMarket = otherMarket_;
        accomplice = accomplice_;
    }

    /// @dev Approves both markets and offers the NFT.
    function prepare(uint256 tokenId_, uint80 price, uint48 expiresAt) external {
        tokenId = tokenId_;
        prenda.setApprovalForAll(address(mercado), true);
        prenda.setApprovalForAll(address(otherMarket), true);
        mercado.list(tokenId_, price, expiresAt);
    }

    /// @dev What to do, and at which moment of the payment (see ITransferHook).
    function arm(Action action_, uint8 phase_) external {
        action = action_;
        phase = phase_;
    }

    function moveAwayAndBack() external {
        require(msg.sender == address(this), "only self");
        otherMarket.move(address(this), accomplice, tokenId);
        otherMarket.move(accomplice, address(this), tokenId);
    }

    function onTokenHook(uint8 phase_) external {
        if (phase_ != phase || hookRan) return;
        hookRan = true;
        holderSeenInHook = prenda.ownerOf(tokenId);
        balanceSeenInHook = IERC20(msg.sender).balanceOf(address(this));

        if (action == Action.Claim) {
            try prenda.claim(tokenId, type(uint256).max, bytes32(0)) {
                actionWorked = true;
            } catch (bytes memory reason) {
                actionError = reason;
            }
        } else if (action == Action.Relist) {
            try mercado.list(tokenId, 10 * 10 ** 6, uint48(block.timestamp + 1 days)) {
                actionWorked = true;
            } catch (bytes memory reason) {
                actionError = reason;
            }
        } else if (action == Action.Revoke) {
            try prenda.setApprovalForAll(address(mercado), false) {
                actionWorked = true;
            } catch (bytes memory reason) {
                actionError = reason;
            }
        } else if (action == Action.MoveAway) {
            try otherMarket.move(address(this), accomplice, tokenId) {
                actionWorked = true;
            } catch (bytes memory reason) {
                actionError = reason;
            }
        } else if (action == Action.MoveAwayAndBack) {
            try this.moveAwayAndBack() {
                actionWorked = true;
            } catch (bytes memory reason) {
                actionError = reason;
            }
        } else if (action == Action.Cancel) {
            try mercado.cancel(tokenId) {
                actionWorked = true;
            } catch (bytes memory reason) {
                actionError = reason;
            }
        }
    }
}

/**
 * @notice Buys in the first sale or on the market and, while it pays, tries to buy the same thing again, to buy
 * another garment, to claim the garment and to offer it for sale.
 */
contract BuyerAttackerMock is ITransferHook {
    Prenda public immutable prenda;
    Venta public immutable venta;
    Mercado public immutable mercado;
    IERC20 public immutable token;

    uint8 public phase;
    bool public onMarket;
    uint32 public dropId;
    uint256 public targetTokenId;
    uint256 public targetPrice;
    uint256 public otherTokenId;
    uint256 public otherPrice;
    bytes32[] public proof;

    bool public hookRan;
    bool public nftExistedInHook;
    address public holderSeenInHook;
    bool public sameAgainWorked;
    bool public otherWorked;
    bool public claimWorked;
    bool public listWorked;

    constructor(Prenda prenda_, Venta venta_, Mercado mercado_, IERC20 token_) {
        prenda = prenda_;
        venta = venta_;
        mercado = mercado_;
        token = token_;
    }

    /// @dev At which moment of the payment to act (see ITransferHook).
    function arm(uint8 phase_) external {
        phase = phase_;
    }

    function approveMarket() external {
        prenda.setApprovalForAll(address(mercado), true);
    }

    function buyFromVenta(
        uint256 tokenId,
        uint32 dropId_,
        uint256 price,
        bytes32[] calldata proof_,
        uint256 otherTokenId_,
        uint256 otherPrice_
    ) external {
        onMarket = false;
        dropId = dropId_;
        targetTokenId = tokenId;
        targetPrice = price;
        otherTokenId = otherTokenId_;
        otherPrice = otherPrice_;
        proof = proof_;
        token.approve(address(venta), 2 * price + otherPrice_);
        venta.buy(tokenId, dropId_, price, proof_);
    }

    function buyFromMercado(uint256 tokenId, uint256 price) external {
        onMarket = true;
        targetTokenId = tokenId;
        targetPrice = price;
        token.approve(address(mercado), 2 * price);
        mercado.buy(tokenId, price);
    }

    function onTokenHook(uint8 phase_) external {
        if (phase_ != phase || hookRan) return;
        hookRan = true;
        try prenda.ownerOf(targetTokenId) returns (address holder) {
            nftExistedInHook = true;
            holderSeenInHook = holder;
        } catch {}

        if (onMarket) {
            try mercado.buy(targetTokenId, targetPrice) {
                sameAgainWorked = true;
            } catch {}
        } else {
            try venta.buy(targetTokenId, dropId, targetPrice, proof) {
                sameAgainWorked = true;
            } catch {}
            try venta.buy(otherTokenId, dropId, otherPrice, proof) {
                otherWorked = true;
            } catch {}
        }
        try prenda.claim(targetTokenId, type(uint256).max, bytes32(0)) {
            claimWorked = true;
        } catch {}
        try mercado.list(targetTokenId, 10 * 10 ** 6, uint48(block.timestamp + 1 days)) {
            listWorked = true;
        } catch {}
    }
}

/**
 * @notice An account that is at once the treasury of the NFT contract and the operator of the sale module. While
 * it is being paid for a garment it closes the drop the buyer is buying from and tries to put that same garment
 * into a new drop, with another fingerprint, another price and the worst storage rules the module allows.
 */
contract OperatorTreasuryAttackerMock is ITransferHook {
    Venta public venta;
    uint256 public tokenId;
    bytes32 public otherHash;
    uint80 public otherPrice;
    uint80 public worstFee;
    uint8 public phase;
    bool public quietly;

    bool public hookRan;
    bool public closeWorked;
    bool public relistWorked;
    bytes public relistError;

    /// @dev As operator: creates a drop with no early window.
    function createDrop(
        Venta venta_,
        uint48 start,
        Prenda.StorageTerms calldata terms,
        Venta.NewItem[] calldata items
    ) external returns (uint32) {
        venta = venta_;
        return venta_.createDrop(start, start, bytes32(0), terms, items);
    }

    /**
     * @dev What to put the garment into, and at which moment of the payment (see ITransferHook). With `quietly_`
     * the attacker swallows a refusal, so that the purchase goes on; without it the refusal undoes the purchase.
     */
    function arm(
        uint256 tokenId_,
        bytes32 otherHash_,
        uint80 otherPrice_,
        uint80 worstFee_,
        uint8 phase_,
        bool quietly_
    ) external {
        tokenId = tokenId_;
        otherHash = otherHash_;
        otherPrice = otherPrice_;
        worstFee = worstFee_;
        phase = phase_;
        quietly = quietly_;
    }

    function relist() public returns (uint32) {
        Venta.NewItem[] memory items = new Venta.NewItem[](1);
        items[0] = Venta.NewItem({tokenId: tokenId, price: otherPrice, contentHash: otherHash});
        uint48 start = uint48(block.timestamp + venta.openingDelay());
        return
            venta.createDrop(
                start,
                start,
                bytes32(0),
                Prenda.StorageTerms({freePeriod: 0, feePerPeriod: worstFee, maxFee: worstFee}),
                items
            );
    }

    function onTokenHook(uint8 phase_) external {
        if (phase_ != phase || hookRan) return;
        hookRan = true;
        (uint32 current, , , ) = venta.itemOf(tokenId);
        venta.closeDrop(current);
        closeWorked = true;

        if (!quietly) {
            relist();
            relistWorked = true;
            return;
        }
        try this.relist() {
            relistWorked = true;
        } catch (bytes memory reason) {
            relistError = reason;
        }
    }
}

/**
 * @notice Treasury of the NFT contract and operator of two sale modules. While it is paid for a garment in the
 * first module, it puts that same garment into a drop of the second one.
 */
contract CrossModuleAttackerMock is ITransferHook {
    Venta public first;
    Venta public second;
    uint256 public tokenId;
    bool public hookRan;

    function setModules(Venta first_, Venta second_, uint256 tokenId_) external {
        first = first_;
        second = second_;
        tokenId = tokenId_;
    }

    function createDrop(
        Venta venta,
        uint48 start,
        Prenda.StorageTerms calldata terms,
        Venta.NewItem[] calldata items
    ) external returns (uint32) {
        return venta.createDrop(start, start, bytes32(0), terms, items);
    }

    function onTokenHook(uint8 phase) external {
        if (phase != 2 || hookRan) return;
        hookRan = true;
        Venta.NewItem[] memory items = new Venta.NewItem[](1);
        items[0] = Venta.NewItem({tokenId: tokenId, price: 10 * 10 ** 6, contentHash: keccak256("other data")});
        uint48 start = uint48(block.timestamp + second.openingDelay());
        second.createDrop(start, start, bytes32(0), Prenda.StorageTerms(0, 0, 0), items);
    }
}

/**
 * @notice Holds an NFT, takes a bid for it and, while it is being paid, does one thing of its choice: it takes a
 * second bid with the same NFT, claims the garment, takes the approval back from the market or lists the NFT.
 */
contract BidSellerAttackerMock is ITransferHook {
    enum Action {
        None,
        TakeSecondBid,
        Claim,
        Revoke,
        List
    }

    Prenda public immutable prenda;
    Mercado public immutable mercado;

    uint256 public tokenId;
    Action public action;
    uint8 public phase;
    address public secondBidder;
    uint256 public secondPrice;

    bool public hookRan;
    bool public actionWorked;
    bytes public actionError;
    address public holderSeenInHook;

    constructor(Prenda prenda_, Mercado mercado_) {
        prenda = prenda_;
        mercado = mercado_;
    }

    /// @dev Approves the market for the NFT it will sell.
    function prepare(uint256 tokenId_) external {
        tokenId = tokenId_;
        prenda.setApprovalForAll(address(mercado), true);
    }

    /// @dev What to do, and at which moment of the payment (see ITransferHook).
    function arm(Action action_, uint8 phase_, address secondBidder_, uint256 secondPrice_) external {
        action = action_;
        phase = phase_;
        secondBidder = secondBidder_;
        secondPrice = secondPrice_;
    }

    function take(address bidder, uint256 price) external {
        mercado.acceptBid(tokenId, bidder, price);
    }

    function onTokenHook(uint8 phase_) external {
        if (phase_ != phase || hookRan) return;
        hookRan = true;
        holderSeenInHook = prenda.ownerOf(tokenId);

        if (action == Action.TakeSecondBid) {
            try mercado.acceptBid(tokenId, secondBidder, secondPrice) {
                actionWorked = true;
            } catch (bytes memory reason) {
                actionError = reason;
            }
        } else if (action == Action.Claim) {
            try prenda.claim(tokenId, type(uint256).max, bytes32(0)) {
                actionWorked = true;
            } catch (bytes memory reason) {
                actionError = reason;
            }
        } else if (action == Action.Revoke) {
            try prenda.setApprovalForAll(address(mercado), false) {
                actionWorked = true;
            } catch (bytes memory reason) {
                actionError = reason;
            }
        } else if (action == Action.List) {
            try mercado.list(tokenId, 10 * 10 ** 6, uint48(block.timestamp + 1 days)) {
                actionWorked = true;
            } catch (bytes memory reason) {
                actionError = reason;
            }
        }
    }
}

/**
 * @notice Bids for a design and, while it pays for the NFT a holder sold it, tries to get more than it paid for:
 * to buy the listing the seller had for that NFT, to claim the garment and to list the NFT.
 */
contract BidderAttackerMock is ITransferHook {
    Prenda public immutable prenda;
    Mercado public immutable mercado;
    IERC20 public immutable token;

    uint8 public phase;
    uint256 public targetTokenId;
    uint256 public listingPrice;

    bytes32 public design;
    uint80 public price;

    bool public hookRan;
    address public holderSeenInHook;
    bool public listingBought;
    bool public claimWorked;
    bool public listWorked;
    bool public secondBidWorked;
    bool public secondSaleWorked;
    bytes public secondSaleError;

    constructor(Prenda prenda_, Mercado mercado_, IERC20 token_) {
        prenda = prenda_;
        mercado = mercado_;
        token = token_;
    }

    /// @dev Bids for `design` and gets ready to act at `phase_` of the payment (see ITransferHook) on the NFT
    /// it expects to be sold, whose seller listed it at `listingPrice_`.
    function bid(
        bytes32 design_,
        uint80 price_,
        uint48 expiresAt,
        uint8 phase_,
        uint256 targetTokenId_,
        uint256 listingPrice_
    ) external {
        design = design_;
        price = price_;
        phase = phase_;
        targetTokenId = targetTokenId_;
        listingPrice = listingPrice_;
        prenda.setApprovalForAll(address(mercado), true);
        token.approve(address(mercado), type(uint256).max);
        mercado.bid(design_, price_, expiresAt, 0, 0, type(uint256).max, 0);
    }

    function onTokenHook(uint8 phase_) external {
        if (phase_ != phase || hookRan) return;
        hookRan = true;
        holderSeenInHook = prenda.ownerOf(targetTokenId);

        try mercado.buy(targetTokenId, listingPrice) {
            listingBought = true;
        } catch {}
        try prenda.claim(targetTokenId, type(uint256).max, bytes32(0)) {
            claimWorked = true;
        } catch {}
        try mercado.list(targetTokenId, 10 * 10 ** 6, uint48(block.timestamp + 1 days)) {
            listWorked = true;
        } catch {}
        // Sell the NFT it does not hold yet into a bid of its own. The bid being paid is already used up, so it
        // makes a new one first, at the same price and with the money for it: the only thing left in the way of
        // that second sale is that the NFT is not the bidder's.
        try mercado.bid(design, price, uint48(block.timestamp + 1 days), 0, 0, type(uint256).max, 0) {
            secondBidWorked = true;
        } catch {}
        try mercado.acceptBid(targetTokenId, address(this), price) {
            secondSaleWorked = true;
        } catch (bytes memory reason) {
            secondSaleError = reason;
        }
    }
}
