// SPDX-License-Identifier: MIT
pragma solidity 0.8.38;

import {ITransferHook} from "./PaymentTokenMocks.sol";

/**
 * @title ScriptedAccountMock
 * @notice Test helper. An account that is a contract and does what it is told: anyone can make it call anything,
 * and when the payment token hands it control at the chosen moment of a payment it runs, once, a list of calls
 * prepared beforehand, and records how each one ended. It stands for any party of a sale that is a contract of
 * somebody who wants more than the sale gives them: a seller, a buyer, a bidder, the account of the brand or the
 * treasury. Never deploy it to a real network.
 */
contract ScriptedAccountMock is ITransferHook {
    struct Step {
        address target;
        bytes data;
    }

    Step[] internal _steps;

    /// @notice The moment of a payment at which the list runs, numbered as in {ITransferHook}.
    uint8 public phase;
    /// @notice How many payments with that moment are let through before the list runs: 0 runs it at the first one.
    uint256 public skip;
    uint256 public seen;
    bool public ran;

    /// @notice Whether each call of the list worked, and what it returned or failed with.
    bool[] public worked;
    bytes[] public answers;

    function arm(uint8 phase_, uint256 skip_) external {
        phase = phase_;
        skip = skip_;
    }

    /// @notice Adds a call to the list.
    function push(address target, bytes calldata data) external {
        _steps.push(Step(target, data));
    }

    /// @notice Makes a call right now. If the call fails, this fails with the same error.
    function exec(address target, bytes calldata data) external returns (bytes memory answer) {
        bool ok;
        (ok, answer) = target.call(data);
        if (!ok) {
            assembly ("memory-safe") {
                revert(add(answer, 0x20), mload(answer))
            }
        }
    }

    function onTokenHook(uint8 phase_) external {
        if (ran || phase_ != phase) return;
        if (seen++ != skip) return;
        ran = true;
        for (uint256 i = 0; i < _steps.length; i++) {
            (bool ok, bytes memory answer) = _steps[i].target.call(_steps[i].data);
            worked.push(ok);
            answers.push(answer);
        }
    }

    /// @notice How many calls of the list have run.
    function stepsRun() external view returns (uint256) {
        return worked.length;
    }
}
