// ==========================================================================
// TRÒ CHƠI BÀI MA THUẬT — card database
// Original IP inspired by Yu-Gi-Oh's structure (elements, levels, tribute
// summon, spell/trap), no copyrighted names/art.
// ==========================================================================

const ELEMENTS = {
  fire:  { label: 'Lửa',  color: '#ff5a3c', icon: '🔥' },
  water: { label: 'Thủy', color: '#2fb8ff', icon: '💧' },
  wind:  { label: 'Phong', color: '#4be3a0', icon: '🌪️' },
  earth: { label: 'Thổ',  color: '#c99a4b', icon: '⛰️' },
  light: { label: 'Quang', color: '#ffe066', icon: '✨' },
  dark:  { label: 'Ám',   color: '#b06bff', icon: '🌑' },
};

// ---- Creatures (Quái Vật) ------------------------------------------------
const CREATURES = [
  // FIRE
  { id: 'fire_imp', name: 'Tiểu Yêu Lửa', element: 'fire', level: 1, atk: 400, def: 200,
    desc: 'Một hồn lửa nghịch ngợm, thích đốt cháy mọi thứ nó chạm vào.', img: 'assets/creatures/fire_imp.jpg' },
  { id: 'ember_warrior', name: 'Chiến Binh Than Hồng', element: 'fire', level: 3, atk: 1400, def: 800,
    desc: 'Giáp trụ của hắn không bao giờ nguội, rèn từ lõi núi lửa.', img: 'assets/creatures/ember_warrior.jpg' },
  { id: 'flame_phoenix', name: 'Phượng Hoàng Lửa', element: 'fire', level: 5, atk: 2100, def: 1200,
    effect: { trigger: 'onDestroyed', type: 'damageOpponent', value: 500 },
    desc: 'Khi bị phá hủy: gây 500 sát thương trực tiếp lên đối phương.', img: 'assets/creatures/flame_phoenix.jpg' },
  { id: 'inferno_dragon_king', name: 'Long Vương Diệm Hỏa', element: 'fire', level: 7, atk: 2700, def: 1800,
    desc: 'Chúa tể của mọi ngọn lửa, hơi thở của nó thiêu rụi cả chiến trường.', img: 'assets/creatures/inferno_dragon_king.jpg' },

  // WATER
  { id: 'bubble_sprite', name: 'Yêu Tinh Bọt Biển', element: 'water', level: 1, atk: 300, def: 300,
    desc: 'Nhỏ bé nhưng trơn tuột, khó lòng bắt được.', img: 'assets/creatures/bubble_sprite.jpg' },
  { id: 'tide_soldier', name: 'Chiến Sĩ Thủy Triều', element: 'water', level: 3, atk: 1300, def: 1000,
    desc: 'Cưỡi trên những con sóng để xung trận.', img: 'assets/creatures/tide_soldier.jpg' },
  { id: 'abyss_serpent', name: 'Rồng Biển Sâu', element: 'water', level: 5, atk: 2000, def: 1500,
    desc: 'Ẩn mình dưới đáy vực thẳm hàng ngàn năm chờ thời cơ.', img: 'assets/creatures/abyss_serpent.jpg' },
  { id: 'frost_queen', name: 'Nữ Hoàng Băng Giá', element: 'water', level: 6, atk: 2400, def: 2000,
    effect: { trigger: 'onSummon', type: 'debuffTargetOpponentMonster', value: 500, permanent: true },
    desc: 'Khi triệu hồi: chọn 1 quái vật đối phương, giảm vĩnh viễn 500 ATK.', img: 'assets/creatures/frost_queen.jpg' },

  // WIND
  { id: 'breeze_fairy', name: 'Tiên Nữ Gió Nhẹ', element: 'wind', level: 1, atk: 350, def: 250,
    desc: 'Bay lượn giữa các cơn gió, hiếm khi bị phát hiện.', img: 'assets/creatures/breeze_fairy.jpg' },
  { id: 'storm_hawk', name: 'Ưng Bão Tố', element: 'wind', level: 3, atk: 1500, def: 700,
    desc: 'Tốc độ của nó nhanh hơn cả tia chớp.', img: 'assets/creatures/storm_hawk.jpg' },
  { id: 'tempest_roc', name: 'Long Điểu Cuồng Phong', element: 'wind', level: 5, atk: 1900, def: 1400,
    desc: 'Đôi cánh của nó tạo ra những cơn lốc xoáy nuốt chửng cả bầu trời.', img: 'assets/creatures/tempest_roc.jpg' },

  // EARTH
  { id: 'pebble_golem', name: 'Golem Đá Nhỏ', element: 'earth', level: 2, atk: 800, def: 1200,
    desc: 'Được nặn ra từ đất sét cổ xưa, chậm chạp nhưng bền bỉ.', img: 'assets/creatures/pebble_golem.jpg' },
  { id: 'stone_guardian', name: 'Chiến Tướng Thạch Giáp', element: 'earth', level: 4, atk: 1600, def: 2200,
    desc: 'Đứng gác cổng địa mạch suốt ngàn năm không lay chuyển.', img: 'assets/creatures/stone_guardian.jpg' },
  { id: 'titan_of_earth', name: 'Cự Thạch Thần', element: 'earth', level: 6, atk: 2200, def: 2600,
    desc: 'Mỗi bước chân của nó làm rung chuyển cả một vùng đồng bằng.', img: 'assets/creatures/titan_of_earth.jpg' },

  // LIGHT
  { id: 'newborn_seraph', name: 'Thiên Sứ Sơ Sinh', element: 'light', level: 2, atk: 900, def: 900,
    desc: 'Ánh sáng còn non nớt, nhưng chứa đựng tiềm năng vô hạn.', img: 'assets/creatures/newborn_seraph.jpg' },
  { id: 'radiant_swordsman', name: 'Kiếm Sĩ Ánh Sáng', element: 'light', level: 4, atk: 1700, def: 1300,
    desc: 'Lưỡi kiếm của hắn phản chiếu chân lý, xuyên thủng bóng tối.', img: 'assets/creatures/radiant_swordsman.jpg' },
  { id: 'archangel_of_judgment', name: 'Đại Thiên Thần Phán Xét', element: 'light', level: 7, atk: 2600, def: 2000,
    effect: { trigger: 'onBattleDamage', type: 'healOwner', value: 800 },
    desc: 'Khi gây sát thương chiến đấu lên đối phương: người điều khiển hồi 800 máu.', img: 'assets/creatures/archangel_of_judgment.jpg' },

  // DARK
  { id: 'shadow_imp', name: 'Quỷ Nhỏ Bóng Tối', element: 'dark', level: 1, atk: 300, def: 200,
    desc: 'Ẩn nấp trong góc tối, chờ đợi con mồi sơ hở.', img: 'assets/creatures/shadow_imp.jpg' },
  { id: 'nightblade_assassin', name: 'Sát Thủ Bóng Đêm', element: 'dark', level: 4, atk: 1800, def: 900,
    effect: { type: 'piercing' },
    desc: 'Xuyên Giáp: khi tấn công quái vật ở tư thế phòng thủ, phần sát thương dư gây trực tiếp lên đối phương.', img: 'assets/creatures/nightblade_assassin.jpg' },
  { id: 'lord_of_abyss', name: 'Chúa Tể Hắc Ám', element: 'dark', level: 8, atk: 3000, def: 2500,
    desc: 'Kẻ ngự trị vực thẳm, hiện thân của bóng tối nguyên thủy.', img: 'assets/creatures/lord_of_abyss.jpg' },
];

// ---- Spells (Phép Thuật) -------------------------------------------------
const SPELLS = [
  { id: 'warriors_fury', name: 'Cuồng Nộ Chiến Thần', icon: '⚔️',
    effect: { type: 'buffAtk', value: 700, target: 'ownMonster', duration: 'turn' },
    desc: 'Chọn 1 quái vật của bạn, tăng 700 ATK đến hết lượt này.' },
  { id: 'curse_of_weakness', name: 'Lời Nguyền Suy Yếu', icon: '💀',
    effect: { type: 'debuffAtk', value: 700, target: 'opponentMonster', duration: 'turn' },
    desc: 'Chọn 1 quái vật đối phương, giảm 700 ATK đến hết lượt này.' },
  { id: 'thunder_judgment', name: 'Thiên Lôi Phán Quyết', icon: '⚡',
    effect: { type: 'destroyIfAtkLte', value: 1500, target: 'opponentMonster' },
    desc: 'Phá hủy 1 quái vật đối phương có ATK từ 1500 trở xuống.' },
  { id: 'soul_revival', name: 'Hồi Sinh Vong Linh', icon: '👻',
    effect: { type: 'reviveFromGraveyard', target: 'ownGraveyardMonster' },
    desc: 'Đặc biệt triệu hồi 1 quái vật từ Mộ của bạn (tư thế phòng thủ).' },
  { id: 'draw_of_wisdom', name: 'Rút Bài Trí Tuệ', icon: '📖',
    effect: { type: 'drawCards', value: 2 },
    desc: 'Rút thêm 2 lá bài từ bộ bài của bạn.' },
  { id: 'protective_barrier', name: 'Khiên Bảo Hộ', icon: '🛡️',
    effect: { type: 'preventDamageOnce', target: 'self' },
    desc: 'Ngăn chặn hoàn toàn lần sát thương tiếp theo mà bạn phải nhận (đến khi được dùng).' },
  { id: 'mystic_cleanse', name: 'Thanh Tẩy Ma Thuật', icon: '🌀',
    effect: { type: 'destroySpellTrap', target: 'opponentSpellTrap' },
    desc: 'Phá hủy 1 lá Phép Thuật/Cạm Bẫy của đối phương (ngửa hoặc úp).' },
  { id: 'blood_sacrifice', name: 'Máu Hiến Tế', icon: '🩸',
    effect: { type: 'sacrificeGainLife', value: 1000, target: 'ownMonster' },
    desc: 'Hi sinh 1 quái vật của bạn (đưa vào Mộ), hồi 1000 máu.' },
  { id: 'double_strike', name: 'Song Kích', icon: '🗡️',
    effect: { type: 'extraAttack', target: 'ownMonster' },
    desc: 'Chọn 1 quái vật của bạn, nó có thể tấn công thêm 1 lần trong lượt này.' },
  { id: 'elemental_wrath', name: 'Thịnh Nộ Nguyên Tố', icon: '☄️',
    effect: { type: 'directDamage', value: 800 },
    desc: 'Gây 800 sát thương trực tiếp lên đối phương.' },
];

// ---- Traps (Cạm Bẫy) ------------------------------------------------------
const TRAPS = [
  { id: 'lightning_counter', name: 'Phản Đòn Chớp Nhoáng', icon: '⚡',
    window: 'onAttackDeclared',
    effect: { type: 'destroyAttackerIfAtkLte', value: 1800, negateDamage: true },
    desc: 'Khi đối phương tấn công: nếu quái vật tấn công có ATK từ 1800 trở xuống, phá hủy nó và vô hiệu hóa sát thương.' },
  { id: 'pitfall_trap', name: 'Hố Sụp Bẫy', icon: '🕳️',
    window: 'onMonsterSummoned',
    effect: { type: 'destroySummonedMonster' },
    desc: 'Ngay sau khi đối phương triệu hồi 1 quái vật: phá hủy quái vật đó.' },
  { id: 'ice_wall', name: 'Tường Băng Ngăn Chặn', icon: '🧊',
    window: 'onAttackDeclared',
    effect: { type: 'negateAttack' },
    desc: 'Khi đối phương tấn công: vô hiệu hóa đòn tấn công đó (không gây thiệt hại).' },
  { id: 'mirror_reflect', name: 'Gương Phản Chiếu', icon: '🪞',
    window: 'onAttackDeclared',
    effect: { type: 'reflectDamage' },
    desc: 'Khi đối phương tấn công: phản sát thương chiến đấu ngược lại chính đối phương.' },
  { id: 'time_sacrifice', name: 'Hi Sinh Thời Gian', icon: '⏳',
    window: 'onOwnBattlePhase',
    effect: { type: 'skipAttackDrawAndHeal', drawValue: 1, healValue: 500 },
    desc: 'Thay vì tấn công trong lượt này: rút 1 lá bài và hồi 500 máu.' },
  { id: 'seal_of_binding', name: 'Vòng Phong Ấn', icon: '🔒',
    window: 'onOpponentMainPhaseStart',
    effect: { type: 'sealOpponentSpells' },
    desc: 'Đầu Main Phase của đối phương: niêm phong, lá Phép Thuật tiếp theo đối phương kích hoạt trong lượt này bị vô hiệu hóa.' },
];

// Attach type/id-based lookups
const CARD_DB = {};
for (const c of CREATURES) CARD_DB[c.id] = { ...c, type: 'creature' };
for (const s of SPELLS) CARD_DB[s.id] = { ...s, type: 'spell' };
for (const t of TRAPS) CARD_DB[t.id] = { ...t, type: 'trap' };

// ---- Default 40-card deck list -------------------------------------------
// qty 2 for the four cheapest level 1-2 creatures, 1 for everything else.
const DECK_LIST = [
  ['fire_imp', 2], ['ember_warrior', 1], ['flame_phoenix', 1], ['inferno_dragon_king', 1],
  ['bubble_sprite', 2], ['tide_soldier', 1], ['abyss_serpent', 1], ['frost_queen', 1],
  ['breeze_fairy', 2], ['storm_hawk', 1], ['tempest_roc', 1],
  ['pebble_golem', 2], ['stone_guardian', 1], ['titan_of_earth', 1],
  ['newborn_seraph', 1], ['radiant_swordsman', 1], ['archangel_of_judgment', 1],
  ['shadow_imp', 1], ['nightblade_assassin', 1], ['lord_of_abyss', 1],
  ['warriors_fury', 1], ['curse_of_weakness', 1], ['thunder_judgment', 1], ['soul_revival', 1],
  ['draw_of_wisdom', 1], ['protective_barrier', 1], ['mystic_cleanse', 1], ['blood_sacrifice', 1],
  ['double_strike', 1], ['elemental_wrath', 1],
  ['lightning_counter', 1], ['pitfall_trap', 1], ['ice_wall', 1], ['mirror_reflect', 1],
  ['time_sacrifice', 1], ['seal_of_binding', 1],
];

function buildDefaultDeck() {
  const deck = [];
  for (const [id, qty] of DECK_LIST) {
    for (let i = 0; i < qty; i++) deck.push(id);
  }
  return deck;
}

// sanity check total = 40
const DECK_TOTAL = DECK_LIST.reduce((sum, [, qty]) => sum + qty, 0);
if (DECK_TOTAL !== 40) {
  console.warn('Deck list does not total 40 cards:', DECK_TOTAL);
}
