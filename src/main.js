import Phaser from "phaser";

const PLAYER_SPEED = 180;
const JUMP_VELOCITY = -600;
const WORLD_GRAVITY = 900;
const FALL_GRAVITY_BOOST = 1200;
const LOW_JUMP_GRAVITY_BOOST = 1800;

let player;
let stars;
let bombs;
let platforms;
let cursors;
let score = 0;
let gameOver = false;
let scoreText;

function preload() {
  this.load.spritesheet("samurai", "/sprite-sheet.png", {
    frameWidth: 192,
    frameHeight: 256
  });
}

function create() {
  const graphics = this.make.graphics({ x: 0, y: 0, add: false });

  graphics.fillStyle(0x0f1220, 1);
  graphics.fillRect(0, 0, 800, 600);
  graphics.generateTexture("sky", 800, 600);
  graphics.clear();

  graphics.fillStyle(0x3a4a5a, 1);
  graphics.fillRect(0, 0, 400, 32);
  graphics.generateTexture("ground", 400, 32);
  graphics.clear();

  graphics.fillStyle(0xf5c542, 1);
  graphics.fillCircle(10, 10, 10);
  graphics.generateTexture("star", 20, 20);
  graphics.clear();

  graphics.fillStyle(0xd63b3b, 1);
  graphics.fillCircle(8, 8, 8);
  graphics.generateTexture("bomb", 16, 16);
  graphics.destroy();

  this.add.image(400, 300, "sky");

  platforms = this.physics.add.staticGroup();
  platforms.create(400, 568, "ground").setScale(2).refreshBody();
  platforms.create(600, 400, "ground");
  platforms.create(50, 250, "ground");
  platforms.create(750, 220, "ground");

  player = this.physics.add.sprite(100, 450, "samurai");
  player.setScale(0.45);
  player.setBounce(0.2);
  player.setCollideWorldBounds(true);
  player.body.setMaxVelocity(PLAYER_SPEED, 900);
  player.body.setSize(player.displayWidth, player.displayHeight, true);

  this.anims.create({
    key: "run",
    frames: this.anims.generateFrameNumbers("samurai", { start: 0, end: 7 }),
    frameRate: 10,
    repeat: -1
  });

  this.anims.create({
    key: "turn",
    frames: [{ key: "samurai", frame: 0 }],
    frameRate: 20
  });

  this.physics.add.collider(player, platforms);

  cursors = this.input.keyboard.createCursorKeys();

  stars = this.physics.add.group({
    key: "star",
    repeat: 11,
    setXY: { x: 12, y: 0, stepX: 70 }
  });

  stars.children.iterate((child) => {
    child.setBounceY(Phaser.Math.FloatBetween(0.4, 0.8));
  });

  this.physics.add.collider(stars, platforms);
  this.physics.add.overlap(player, stars, collectStar, null, this);

  scoreText = this.add.text(16, 16, "score: 0", {
    fontSize: "32px",
    fill: "#fff"
  });

  bombs = this.physics.add.group();
  this.physics.add.collider(bombs, platforms);
  this.physics.add.collider(player, bombs, hitBomb, null, this);
}

function update(_time, delta) {
  if (gameOver) {
    return;
  }

  if (cursors.left.isDown) {
    player.setVelocityX(-PLAYER_SPEED);
    player.setFlipX(true);
    player.anims.play("run", true);
  } else if (cursors.right.isDown) {
    player.setVelocityX(PLAYER_SPEED);
    player.setFlipX(false);
    player.anims.play("run", true);
  } else {
    player.setVelocityX(0);
    player.setFlipX(false);
    player.anims.play("turn");
  }

  const onGround = player.body.blocked.down || player.body.touching.down;

  if (Phaser.Input.Keyboard.JustDown(cursors.up) && onGround) {
    player.setVelocityY(JUMP_VELOCITY);
  }

  const dt = delta / 1000;
  if (player.body.velocity.y > 0) {
    player.setVelocityY(player.body.velocity.y + FALL_GRAVITY_BOOST * dt);
  } else if (player.body.velocity.y < 0 && cursors.up.isUp) {
    player.setVelocityY(player.body.velocity.y + LOW_JUMP_GRAVITY_BOOST * dt);
  }
}

function collectStar(playerSprite, star) {
  star.disableBody(true, true);

  score += 10;
  scoreText.setText(`score: ${score}`);

  if (stars.countActive(true) === 0) {
    stars.children.iterate((child) => {
      child.enableBody(true, child.x, 0, true, true);
    });

    const x = playerSprite.x < 400 ? Phaser.Math.Between(400, 800) : Phaser.Math.Between(0, 400);
    const bomb = bombs.create(x, 16, "bomb");
    bomb.setBounce(1);
    bomb.setCollideWorldBounds(true);
    bomb.setVelocity(Phaser.Math.Between(-200, 200), 20);
    bomb.allowGravity = false;
  }
}

function hitBomb(playerSprite) {
  this.physics.pause();

  playerSprite.setTint(0xff0000);
  playerSprite.anims.play("turn");

  gameOver = true;
}

const config = {
  type: Phaser.AUTO,
  parent: "game",
  width: 800,
  height: 600,
  physics: {
    default: "arcade",
    arcade: {
      gravity: { y: WORLD_GRAVITY },
      debug: false
    }
  },
  scene: {
    preload,
    create,
    update
  }
};

new Phaser.Game(config);
