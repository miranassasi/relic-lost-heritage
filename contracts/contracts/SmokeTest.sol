// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

/// Temporary fixture for the local Hardhat network.
contract SmokeTest {
    uint256 public value;

    function increment() external {
        ++value;
    }
}
