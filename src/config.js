export const WORLD_WIDTH = 480;

export const ROAD = {
  left: 64,
  right: 416,
  laneX: [152, 328],
};

export const GAME = {
  targetProducts: 10,
  startingLives: 3,
  baseSpeed: 180,
  maxSpeed: 330,
  acceleration: 3.2,
  laneChangeSpeedFactor: 1.55,
  invulnerabilityDuration: 1.05,
  countdownDuration: 3,
  initialProductDelay: 6.5,
  productSpawnMin: 5,
  productSpawnMax: 10,
  initialDecoyDelay: 11,
  decoySpawnMin: 9,
  decoySpawnMax: 14,
  playerYRatio: 0.74,
  deliveryHomeY: 190,
  deliveryDuration: 2.8,
  deliveryPlayerOffset: 48,
  maxParticles: 140,
};

export const PRODUCT_TYPES = ['bread', 'milk', 'apple', 'cheese'];

// Lateral hitboxes cover the divider while leaving the opposite lane safe.
export const OBSTACLES = {
  car: { width: 76, height: 112, hitWidth: 146, hitHeight: 88 },
  puddle: { width: 96, height: 58, hitWidth: 146, hitHeight: 36 },
  pothole: { width: 78, height: 62, hitWidth: 146, hitHeight: 44 },
  tree: { width: 88, height: 88, hitWidth: 146, hitHeight: 62 },
  roadwork: { width: 128, height: 210, hitWidth: 146, hitHeight: 190 },
};

export const OBSTACLE_TYPES = Object.keys(OBSTACLES);

export const PRIZES = [
  {
    id: 'discount',
    shortLabel: '−10%',
    title: 'Скидка 10%',
    description: 'Промокод на следующий заказ',
    code: 'COURIER10',
  },
  {
    id: 'bonus',
    shortLabel: '100',
    title: '100 бонусов',
    description: 'Демонстрационные бонусы на следующий заказ',
    code: 'BONUS100',
  },
  {
    id: 'delivery',
    shortLabel: '0 ₽',
    title: 'Бесплатная доставка',
    description: 'Для следующего демонстрационного заказа',
    code: 'FREEDEL',
  },
];

export const PALETTE = {
  ink: '#173f35',
  green: '#247558',
  greenDark: '#15513e',
  greenLight: '#78d9a9',
  grass: '#a9dfa2',
  grassDark: '#79bf7d',
  yellow: '#ffd35a',
  coral: '#ff8873',
  cream: '#fffaf0',
  road: '#ece9df',
  roadLine: '#d5d1c5',
  white: '#ffffff',
  blue: '#69bce2',
};
