// SPDX-License-Identifier: UNLICENSED
pragma solidity 0.8.39;

contract RelicGame {
    struct Player {
        bool registered;
        bool tutorialDone;
        uint8 unlockedCity;
        bool finished;
        uint8[4] tools;
        uint8[3] masks;
        uint8[3] pity;
        uint64 nonce;
        uint256 coins;
        uint256 xp;
        uint32[17] inventory;
        uint32[17][3] discovered;
        uint32[3] mined;
    }
    struct Trade {
        address maker;
        uint8 giveItem;
        uint32 giveQty;
        uint8 wantItem;
        uint32 wantQty;
        uint8 status;
    }
    mapping(address => Player) private players;
    mapping(uint256 => Trade) private trades;
    uint256 private nextOffer = 1;

    event TradeCreated(uint256 indexed offerId, address indexed maker);
    event TradeAccepted(uint256 indexed offerId, address indexed taker);
    event TradeCancelled(uint256 indexed offerId);
    event Excavated(address indexed player, uint8 cityId, uint8 quantity);
    event CityUnlocked(address indexed player, uint8 cityId);

    function getPlayer(address player) external view returns (
        bool registered, bool tutorialDone, uint256 coins, uint256 xp, uint8 unlockedCity,
        bool finished, uint8[4] memory toolLevels, uint32[17] memory inventory,
        uint32[17][3] memory discovered, uint32[3] memory mined, uint8[3] memory achievementMasks
    ) {
        Player storage p = players[player];
        return (p.registered,p.tutorialDone,p.coins,p.xp,p.unlockedCity,p.finished,
            p.tools,p.inventory,p.discovered,p.mined,p.masks);
    }

    function registerPlayer() external {
        Player storage p = players[msg.sender];
        require(!p.registered, "Already registered");
        p.registered = true;
        p.coins = 100;
        p.tools[2] = 1;
    }

    function completeTutorial() external {
        Player storage p = players[msg.sender];
        require(p.registered && !p.tutorialDone, "Tutorial unavailable");
        p.tutorialDone = true;
        p.coins += 30;
        p.inventory[14] = 1;
        p.tools[0] = 1;
        p.tools[3] = 1;
        p.unlockedCity = 1;
        emit CityUnlocked(msg.sender, 1);
    }

    function excavate(uint8 cityId, uint8[] calldata tileIds) external {
        Player storage p = players[msg.sender];
        require(cityId > 0 && cityId <= p.unlockedCity, "City locked");
        require(tileIds.length > 0 && tileIds.length <= 8, "Invalid batch");
        uint8[8] memory tools = [uint8(2),2,0,0,3,3,1,1];
        uint8[8] memory tiers = [uint8(1),2,1,2,1,2,1,3];
        for (uint256 i; i < tileIds.length; ++i) {
            uint8 tile = tileIds[i];
            require(tile < 8 && (cityId != 1 || tile == 0 || tile == 2 || tile == 4)
                && (cityId != 2 || tile != 7), "Invalid tile");
            require(p.tools[tools[tile]] >= tiers[tile], "Tool tier");
            _harvest(p, cityId, tile);
        }
        _evaluate(p);
        emit Excavated(msg.sender, cityId, uint8(tileIds.length));
    }

    function _target(uint8 city) private pure returns (uint8) {
        return city == 1 ? 6 : city == 2 ? 8 : 9;
    }

    function _harvest(Player storage p, uint8 city, uint8 tile) private {
        uint8 row = city - 1;
        // Predictable demo PRNG. The chain cannot verify the rendered board or mining skill.
        uint256 roll = uint256(keccak256(abi.encode(msg.sender, ++p.nonce, city, tile)));
        uint8 item = _drop(city, tile, roll);
        uint8 target = _target(city);
        if (tile == (city == 3 ? 6 : 4) && p.discovered[row][target] < (city == 1 ? 3 : 2)) {
            if (++p.pity[row] >= city + 3) item = target;
            if (item == target) p.pity[row] = 0;
        }
        if (item >= 6 && p.discovered[0][item] == 0 && p.discovered[1][item] == 0
            && p.discovered[2][item] == 0) {
            p.xp += item < 9 ? 30 : item < 12 ? 75 : 200;
        }
        ++p.inventory[item];
        ++p.discovered[row][item];
        uint32 count = ++p.mined[row];
        if (count <= 24) p.xp += 5;
        if (count == 6) p.inventory[city == 1 ? 2 : city == 2 ? 4 : 5] += city == 3 ? 3 : 6;
    }

    function _drop(uint8 city, uint8 tile, uint256 roll) private pure returns (uint8) {
        bytes[8] memory pools = [
            bytes(hex"01020305"), bytes(hex"02030405"), bytes(hex"020405"), bytes(hex"02040509"),
            bytes(hex"0306070a"), bytes(hex"03080b0d"), bytes(hex"0204090c"), bytes(hex"04090c0d")
        ];
        bytes memory pool = tile == 4 && city > 1 ? bytes(hex"03080b") : pools[tile];
        uint8[5][3] memory weights = [
            [uint8(50),28,15,6,1], [uint8(40),30,20,8,2], [uint8(30),30,25,12,3]
        ];
        uint8[5] memory counts;
        for (uint256 i; i < pool.length; ++i) ++counts[_rarity(uint8(pool[i]))];

        uint256[4] memory cumulative;
        uint256 total;
        for (uint256 i; i < pool.length; ++i) {
            uint8 rarity = _rarity(uint8(pool[i]));
            total += uint256(weights[city-1][rarity]) * 60 / counts[rarity];
            cumulative[i] = total;
        }
        roll %= total;
        for (uint256 i; i < pool.length; ++i) {
            if (roll < cumulative[i]) return uint8(pool[i]);
        }
        revert("Empty pool");
    }

    function _rarity(uint8 item) private pure returns (uint8) {
        if (item <= 3) return 0;
        if (item <= 5) return 1;
        if (item <= 8) return 2;
        if (item <= 11) return 3;
        return 4;
    }

    function _award(Player storage p, uint8 row, uint8 flag) private {
        if ((p.masks[row] & flag) != 0) return;
        p.masks[row] |= flag;
        p.coins += 20;
        p.xp += 50;
    }

    function _evaluate(Player storage p) private {
        for (uint8 row; row < p.unlockedCity; ++row) {
            if (p.mined[row] >= 12 + 6 * row) _award(p,row,1);
            if (p.discovered[row][_target(row + 1)] >= (row == 0 ? 3 : 2)) _award(p,row,2);
            bool toolMet = row == 0 ? p.tools[2] >= 2 :
                row == 1 ? (p.tools[0] >= 3 || p.tools[3] >= 3) :
                (p.tools[0] >= 4 || p.tools[1] >= 4 || p.tools[2] >= 4 || p.tools[3] >= 4);
            if (toolMet) _award(p,row,4);
        }
    }

    function sellItem(uint8 itemId, uint32 quantity) external {
        Player storage p = players[msg.sender];
        require(p.registered && itemId > 0 && itemId <= 13 && quantity > 0, "Invalid sale");
        uint16[14] memory prices = [uint16(0),3,5,6,12,15,25,35,45,80,100,120,200,300];
        require(p.inventory[itemId] >= quantity, "Insufficient items");
        p.inventory[itemId] -= quantity;
        p.coins += uint256(quantity) * prices[itemId];
    }

    function _spend(Player storage p, uint256 coins, uint8 item, uint8 quantity) private {
        require(p.coins >= coins && p.inventory[item] >= quantity, "Insufficient resources");
        p.coins -= coins;
        p.inventory[item] -= quantity;
    }

    function upgradeTool(uint8 toolId) external {
        Player storage p = players[msg.sender];
        require(p.tutorialDone && toolId < 4, "Invalid tool");
        uint8 level = p.tools[toolId];
        require(level > 0 && level < 5, "Upgrade unavailable");
        uint16[5] memory cost = [uint16(0),40,90,180,350];
        uint8[5] memory material = [uint8(0),2,4,9,12];
        _spend(p, cost[level], material[level], level <= 2 ? 3 : level == 3 ? 2 : 1);
        ++p.tools[toolId];
        p.xp += 25;
        _evaluate(p);
    }

    function restoreCity(uint8 cityId) external {
        Player storage p = players[msg.sender];
        require(cityId > 0 && cityId <= p.unlockedCity && p.masks[cityId-1] == 7, "Restore unavailable");
        uint16 price = cityId == 1 ? 60 : cityId == 2 ? 120 : 200;
        _spend(p, price, cityId == 1 ? 2 : cityId == 2 ? 4 : 5, 3);
        _award(p,cityId-1,8);
        p.xp += 200;
        p.coins += cityId == 3 ? 300 : price;
        if (cityId < 3) {
            p.inventory[14 + cityId] = 1;
            if (cityId == 1) p.tools[1] = 1;
            else require(p.inventory[15] > 0 && p.inventory[16] > 0, "Missing certificates");
            p.unlockedCity = cityId + 1;
            emit CityUnlocked(msg.sender, p.unlockedCity);
            _evaluate(p);
        } else p.finished = true;
    }

    function createTradeOffer(uint8 giveItem, uint32 giveQty, uint8 wantItem, uint32 wantQty) external returns (uint256) {
        Player storage p = players[msg.sender];
        require(p.tutorialDone && giveItem > 0 && giveItem <= 13 && wantItem > 0 && wantItem <= 13
            && giveItem != wantItem && giveQty > 0 && wantQty > 0, "Invalid offer");
        require(p.inventory[giveItem] >= giveQty, "Insufficient items");
        p.inventory[giveItem] -= giveQty;
        uint256 id = nextOffer++;
        trades[id] = Trade(msg.sender,giveItem,giveQty,wantItem,wantQty,1);
        emit TradeCreated(id,msg.sender);
        return id;
    }

    function acceptTradeOffer(uint256 offerId) external {
        Trade storage t = trades[offerId];
        Player storage taker = players[msg.sender];
        require(taker.tutorialDone && t.status == 1 && t.maker != msg.sender, "Cannot accept");
        require(taker.inventory[t.wantItem] >= t.wantQty, "Insufficient items");
        t.status = 2;
        taker.inventory[t.wantItem] -= t.wantQty;
        taker.inventory[t.giveItem] += t.giveQty;
        players[t.maker].inventory[t.wantItem] += t.wantQty;
        emit TradeAccepted(offerId,msg.sender);
    }

    function cancelTradeOffer(uint256 offerId) external {
        Trade storage t = trades[offerId];
        require(t.status == 1 && t.maker == msg.sender, "Cannot cancel");
        t.status = 3;
        players[msg.sender].inventory[t.giveItem] += t.giveQty;
        emit TradeCancelled(offerId);
    }

    function getTrade(uint256 offerId) external view returns (address maker, uint8 giveItem,
        uint32 giveQty, uint8 wantItem, uint32 wantQty, uint8 status) {
        Trade storage t = trades[offerId];
        return (t.maker,t.giveItem,t.giveQty,t.wantItem,t.wantQty,t.status);
    }
}
