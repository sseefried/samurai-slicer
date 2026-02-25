import Phaser from "phaser";

let player;
let stars;
let bombs;
let platforms;
let cursors;
let score = 0;
let gameOver = false;
let scoreText;

function preload() {
}

function create() {
  this.add.rectangle(0, 0, 800, 600, 0x87ceeb).setOrigin(0);

  const graphics = this.make.graphics({ x: 0, y: 0, add: false });
  graphics.fillStyle(0xffffff, 1);
  graphics.fillRect(0, 0, 2, 2);
  graphics.generateTexture("pixel", 2, 2);
  graphics.destroy();

  platforms = this.physics.add.staticGroup();
  platforms.create(400, 568, "pixel").setDisplaySize(800, 64).refreshBody();
  platforms.create(600, 400, "pixel").setDisplaySize(220, 28).refreshBody();
  platforms.create(50, 250, "pixel").setDisplaySize(220, 28).refreshBody();
  platforms.create(750, 220, "pixel").setDisplaySize(220, 28).refreshBody();

  player = this.physics.add.image(100, 450, "pixel");
  player.setDisplaySize(32, 48);
  player.setTint(0x222222);
  player.body.setSize(32, 48, true);
  player.setBounce(0.2);
  player.setCollideWorldBounds(true);

  this.physics.add.collider(player, platforms);

  cursors = this.input.keyboard.createCursorKeys();

  stars = this.physics.add.group({
    key: "pixel",
    repeat: 11,
    setXY: { x: 12, y: 0, stepX: 70 }
  });

  stars.children.iterate((child) => {
    child.setDisplaySize(20, 20);
    child.setTint(0xffd43b);
    child.body.setSize(20, 20, true);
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

function update() {
  if (gameOver) {
    return;
  }

  if (cursors.left.isDown) {
    player.setVelocityX(-160);
    player.setFlipX(true);
  } else if (cursors.right.isDown) {
    player.setVelocityX(160);
    player.setFlipX(false);
  } else {
    player.setVelocityX(0);
  }

  if (cursors.up.isDown && player.body.touching.down) {
    player.setVelocityY(-330);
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
    const bomb = bombs.create(x, 16, "pixel");
    bomb.setDisplaySize(16, 16);
    bomb.setTint(0xcc3333);
    bomb.body.setSize(16, 16, true);
    bomb.setBounce(1);
    bomb.setCollideWorldBounds(true);
    bomb.setVelocity(Phaser.Math.Between(-200, 200), 20);
    bomb.allowGravity = false;
  }
}

function hitBomb(playerSprite) {
  this.physics.pause();

  playerSprite.setTint(0xff0000);

  gameOver = true;
}

const config = {
  type: Phaser.CANVAS,
  width: 800,
  height: 600,
  physics: {
    default: "arcade",
    arcade: {
      gravity: { y: 300 },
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
