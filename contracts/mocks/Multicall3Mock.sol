// SPDX-License-Identifier: MIT
pragma solidity 0.8.38;

/**
 * @title Multicall3Mock
 * @notice Test helper. The one function of Multicall3 the website reads with, `aggregate3`, with the same shape:
 * with it at the address Multicall3 has on public networks, a local node answers the questions of the site in
 * batches, as those networks do, and the local tests go through the same path. The real Multicall3 is already
 * deployed on the public networks: never deploy this one there.
 */
contract Multicall3Mock {
    struct Call3 {
        address target;
        bool allowFailure;
        bytes callData;
    }

    struct Result {
        bool success;
        bytes returnData;
    }

    error CallFailed(uint256 index);

    /// @notice Makes every call and returns how each one ended. A call that fails stops everything only when it
    /// was not allowed to fail.
    function aggregate3(Call3[] calldata calls) external payable returns (Result[] memory returnData) {
        returnData = new Result[](calls.length);
        for (uint256 i = 0; i < calls.length; i++) {
            (bool success, bytes memory answer) = calls[i].target.call(calls[i].callData);
            if (!success && !calls[i].allowFailure) revert CallFailed(i);
            returnData[i] = Result({success: success, returnData: answer});
        }
    }
}
