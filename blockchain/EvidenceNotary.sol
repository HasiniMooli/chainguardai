// SPDX-License-Identifier: MIT
pragma solidity ^0.8.19;

contract EvidenceNotary {

    // ================================
    // ROLE MANAGEMENT
    // ================================

    address public admin;

    mapping(address => bool) public authorizedAgencies;

    modifier onlyAdmin() {
        require(msg.sender == admin, "Only admin allowed");
        _;
    }

    modifier onlyAgency() {
        require(
            authorizedAgencies[msg.sender],
            "Not an authorized agency"
        );
        _;
    }

    constructor() {
        admin = msg.sender;
        authorizedAgencies[msg.sender] = true;

        emit AgencyAdded(msg.sender);
    }

    // Transfer admin (important feature)
    function transferAdmin(address newAdmin) external onlyAdmin {
        require(newAdmin != address(0), "Invalid address");

        admin = newAdmin;

        // Ensure new admin is also an agency
        authorizedAgencies[newAdmin] = true;

        emit AdminTransferred(msg.sender, newAdmin);
    }

    function addAgency(address _agency) external onlyAdmin {
        require(_agency != address(0), "Invalid address");
        require(!authorizedAgencies[_agency], "Already added");

        authorizedAgencies[_agency] = true;

        emit AgencyAdded(_agency);
    }

    function removeAgency(address _agency) external onlyAdmin {
        require(authorizedAgencies[_agency], "Not an agency");

        authorizedAgencies[_agency] = false;

        emit AgencyRemoved(_agency);
    }

    // ================================
    // HASH STORAGE
    // ================================

    mapping(uint256 => mapping(uint256 => bytes32)) private reportHashes;
    mapping(uint256 => mapping(uint256 => bool)) private hashExists;
    mapping(bytes32 => bool) private hashUsed;

    // ================================
    // EVENTS
    // ================================

    event HashStored(
        uint256 reportId,
        uint256 version,
        bytes32 hash,
        address indexed storedBy,
        uint256 timestamp
    );

    event AgencyAdded(address indexed agency);
    event AgencyRemoved(address indexed agency);

    event AdminTransferred(
        address indexed oldAdmin,
        address indexed newAdmin
    );

    // ================================
    // CORE FUNCTIONS
    // ================================

    function storeHash(
        uint256 reportId,
        uint256 version,
        bytes32 hash
    ) external onlyAgency {

        require(reportId > 0, "Invalid reportId");
        require(version > 0, "Invalid version");
        require(hash != bytes32(0), "Invalid hash");

        require(
            !hashExists[reportId][version],
            "Version already exists"
        );

        require(
            !hashUsed[hash],
            "Hash already used globally"
        );

        reportHashes[reportId][version] = hash;
        hashExists[reportId][version] = true;
        hashUsed[hash] = true;

        emit HashStored(
            reportId,
            version,
            hash,
            msg.sender,
            block.timestamp
        );
    }

    function getHash(
        uint256 reportId,
        uint256 version
    ) external view returns (bytes32) {

        require(
            hashExists[reportId][version],
            "Hash not found"
        );

        return reportHashes[reportId][version];
    }

    function verifyHash(
        uint256 reportId,
        uint256 version,
        bytes32 inputHash
    ) external view returns (bool) {

        require(
            hashExists[reportId][version],
            "Hash not found"
        );

        return reportHashes[reportId][version] == inputHash;
    }

    // ================================
    // HELPER FUNCTIONS
    // ================================

    function isHashUsed(bytes32 hash) external view returns (bool) {
        return hashUsed[hash];
    }

    function isAgency(address user) external view returns (bool) {
        return authorizedAgencies[user];
    }
}