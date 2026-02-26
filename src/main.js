import Phaser from "phaser";

const PLAYER_SPEED = 180;
const JUMP_VELOCITY = -600;
const WORLD_GRAVITY = 900;
const FALL_GRAVITY_BOOST = 1200;
const LOW_JUMP_GRAVITY_BOOST = 1800;

let player;
let stars;
let bombs;
let projectiles;
let platforms;
let cursors;
let jumpKey;
let slashKey;
let score = 0;
let gameOver = false;
let scoreText;
let isSlashing = false;
let facingDirection = 1;
let lastSlashTime = 0;

const PROJECTILE_SPEED = 500;
const SLASH_COOLDOWN_MS = 120;
const MAX_PROJECTILES = 32;

function preload() {
  this.load.spritesheet("samurai", "/sprite-sheet.png", {
    frameWidth: 192,
    frameHeight: 256
  });
}

function create() {
  score = 0;
  gameOver = false;
  isSlashing = false;
  facingDirection = 1;
  lastSlashTime = 0;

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
  graphics.clear();

  graphics.fillStyle(0xd8f2ff, 1);
  graphics.fillRect(0, 0, 20, 4);
  graphics.generateTexture("projectile", 20, 4);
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

  this.anims.create({
    key: "slash",
    frames: this.anims.generateFrameNumbers("samurai", { start: 8, end: 15 }),
    frameRate: 14
  });

  this.physics.add.collider(player, platforms);

  cursors = this.input.keyboard.createCursorKeys();
  jumpKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
  slashKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SHIFT);

  player.on("animationcomplete-slash", () => {
    isSlashing = false;
  });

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
  projectiles = this.physics.add.group({
    maxSize: MAX_PROJECTILES
  });

  this.physics.add.collider(bombs, platforms);
  this.physics.add.collider(player, bombs, hitBomb, null, this);
  this.physics.add.overlap(projectiles, bombs, hitBombWithProjectile, null, this);
}

function update(_time, delta) {
  if (gameOver) {
    if (Phaser.Input.Keyboard.JustDown(jumpKey)) {
      this.scene.restart();
    }
    return;
  }

  const canSlash = this.time.now - lastSlashTime >= SLASH_COOLDOWN_MS;
  if (Phaser.Input.Keyboard.JustDown(slashKey) && !isSlashing && canSlash) {
    lastSlashTime = this.time.now;
    isSlashing = true;
    player.setVelocityX(0);
    player.setFlipX(facingDirection < 0);
    player.anims.play("slash", true);
    fireProjectile(this);
  }

  if (!isSlashing) {
    if (cursors.left.isDown) {
      player.setVelocityX(-PLAYER_SPEED);
      facingDirection = -1;
      player.setFlipX(true);
      player.anims.play("run", true);
    } else if (cursors.right.isDown) {
      player.setVelocityX(PLAYER_SPEED);
      facingDirection = 1;
      player.setFlipX(false);
      player.anims.play("run", true);
    } else {
      player.setVelocityX(0);
      player.setFlipX(facingDirection < 0);
      player.anims.play("turn");
    }
  }

  const onGround = player.body.blocked.down || player.body.touching.down;

  const jumpPressed = Phaser.Input.Keyboard.JustDown(cursors.up) || Phaser.Input.Keyboard.JustDown(jumpKey);
  const jumpHeld = cursors.up.isDown || jumpKey.isDown;

  if (!isSlashing && jumpPressed && onGround) {
    player.setVelocityY(JUMP_VELOCITY);
  }

  const dt = delta / 1000;
  if (player.body.velocity.y > 0) {
    player.setVelocityY(player.body.velocity.y + FALL_GRAVITY_BOOST * dt);
  } else if (player.body.velocity.y < 0 && !jumpHeld) {
    player.setVelocityY(player.body.velocity.y + LOW_JUMP_GRAVITY_BOOST * dt);
  }

  projectiles.children.iterate((projectile) => {
    if (!projectile.active) {
      return;
    }
    if (projectile.x < -40 || projectile.x > 840 || projectile.y < -40 || projectile.y > 640) {
      projectile.disableBody(true, true);
    }
  });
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

function fireProjectile(scene) {
  const offsetX = facingDirection > 0 ? 40 : -40;
  const projectile = projectiles.get(player.x + offsetX, player.y - 12, "projectile");
  if (!projectile) {
    return;
  }
  projectile.enableBody(true, player.x + offsetX, player.y - 12, true, true);
  projectile.body.allowGravity = false;
  projectile.setVelocityX(PROJECTILE_SPEED * facingDirection);
  projectile.setCollideWorldBounds(false);
}

function hitBombWithProjectile(projectile, bomb) {
  projectile.disableBody(true, true);
  bomb.destroy();
}

function createGame1() {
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
}

function lineCross(a, b, p) {
  return (b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x);
}

function lineIntersectionOnSegment(segmentStart, segmentEnd, lineStart, lineEnd) {
  const startSide = lineCross(lineStart, lineEnd, segmentStart);
  const endSide = lineCross(lineStart, lineEnd, segmentEnd);
  const denominator = startSide - endSide;
  if (Math.abs(denominator) < 1e-6) {
    return { x: segmentEnd.x, y: segmentEnd.y };
  }
  const t = startSide / denominator;
  return {
    x: segmentStart.x + (segmentEnd.x - segmentStart.x) * t,
    y: segmentStart.y + (segmentEnd.y - segmentStart.y) * t
  };
}

function clipPolygonByLine(polygon, lineStart, lineEnd, keepLeft) {
  if (!polygon.length) {
    return [];
  }
  const clipped = [];
  for (let i = 0; i < polygon.length; i += 1) {
    const current = polygon[i];
    const next = polygon[(i + 1) % polygon.length];
    const currentSide = lineCross(lineStart, lineEnd, current);
    const nextSide = lineCross(lineStart, lineEnd, next);
    const currentInside = keepLeft ? currentSide >= -1e-6 : currentSide <= 1e-6;
    const nextInside = keepLeft ? nextSide >= -1e-6 : nextSide <= 1e-6;

    if (currentInside && nextInside) {
      clipped.push({ x: next.x, y: next.y });
      continue;
    }

    if (currentInside && !nextInside) {
      clipped.push(lineIntersectionOnSegment(current, next, lineStart, lineEnd));
      continue;
    }

    if (!currentInside && nextInside) {
      clipped.push(lineIntersectionOnSegment(current, next, lineStart, lineEnd));
      clipped.push({ x: next.x, y: next.y });
    }
  }
  return clipped;
}

function splitPolygonByLine(polygon, lineStart, lineEnd) {
  const left = clipPolygonByLine(polygon, lineStart, lineEnd, true);
  const right = clipPolygonByLine(polygon, lineStart, lineEnd, false);
  return [left, right].filter((part) => part.length >= 3);
}

function polygonAverageY(points) {
  if (!points.length) {
    return 0;
  }
  const totalY = points.reduce((sum, point) => sum + point.y, 0);
  return totalY / points.length;
}

function polygonCentroid(points) {
  let signedAreaTwice = 0;
  let centroidXTimesSixArea = 0;
  let centroidYTimesSixArea = 0;

  for (let i = 0; i < points.length; i += 1) {
    const current = points[i];
    const next = points[(i + 1) % points.length];
    const cross = current.x * next.y - next.x * current.y;
    signedAreaTwice += cross;
    centroidXTimesSixArea += (current.x + next.x) * cross;
    centroidYTimesSixArea += (current.y + next.y) * cross;
  }

  if (Math.abs(signedAreaTwice) < 1e-6) {
    const sum = points.reduce(
      (acc, point) => ({ x: acc.x + point.x, y: acc.y + point.y }),
      { x: 0, y: 0 }
    );
    return { x: sum.x / points.length, y: sum.y / points.length };
  }

  return {
    x: centroidXTimesSixArea / (3 * signedAreaTwice),
    y: centroidYTimesSixArea / (3 * signedAreaTwice)
  };
}

function rotatePoint(point, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: point.x * cos - point.y * sin,
    y: point.x * sin + point.y * cos
  };
}

function scalePolygon(polygon, scale) {
  return polygon.map((point) => ({
    x: point.x * scale,
    y: point.y * scale
  }));
}

function drawFilledPolygon(graphics, points) {
  graphics.clear();
  if (points.length < 3) {
    return;
  }
  graphics.fillStyle(0xffffff, 1);
  graphics.beginPath();
  graphics.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) {
    graphics.lineTo(points[i].x, points[i].y);
  }
  graphics.closePath();
  graphics.fillPath();
}

function drawPolygonOutline(graphics, points, close = true) {
  if (points.length < 2) {
    return;
  }
  graphics.beginPath();
  graphics.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i += 1) {
    graphics.lineTo(points[i].x, points[i].y);
  }
  if (close) {
    graphics.closePath();
  }
  graphics.strokePath();
}

function createGame2() {
  function preloadGame2() {
    this.load.image("samuraiProfile", "/samurai-big-profile.png");
  }

  function createGame2Scene() {
    const gameWidth = 800;
    const gameHeight = 900;
    const pieceDensity = 0.01;
    const piecePhysics = [
      { friction: 0, frictionAir: 0.05 },
      { friction: 0.1, frictionAir: 0.1 },
      { friction: 0, frictionAir: 0.1 }
    ];

    this.cameras.main.setBackgroundColor("#10131f");

    const centerX = gameWidth / 2;
    const centerY = gameHeight / 2;
    const source = this.textures.get("samuraiProfile").getSourceImage();
    const profileScale = 0.56;
    const displayWidth = source.width * profileScale;
    const displayHeight = source.height * profileScale;

    const silhouetteSource = [
      { x: -330, y: -540 },
      { x: -20, y: -590 },
      { x: 250, y: -430 },
      { x: 390, y: -140 },
      { x: 320, y: 500 },
      { x: 10, y: 590 },
      { x: -310, y: 520 },
      { x: -420, y: -120 }
    ];

    const cut1StartSource = { x: -390, y: -220 };
    const cut1EndSource = { x: 330, y: 40 };
    const cut2StartSource = { x: -340, y: 80 };
    const cut2EndSource = { x: 320, y: 320 };

    const basePolygon = scalePolygon(silhouetteSource, profileScale);
    const baseCentroid = polygonCentroid(basePolygon);
    const cut1Start = scalePolygon([cut1StartSource], profileScale)[0];
    const cut1End = scalePolygon([cut1EndSource], profileScale)[0];
    const cut2Start = scalePolygon([cut2StartSource], profileScale)[0];
    const cut2End = scalePolygon([cut2EndSource], profileScale)[0];

    const firstSplit = splitPolygonByLine(basePolygon, cut1Start, cut1End);
    if (firstSplit.length !== 2) {
      throw new Error("First diagonal cut did not produce two polygons.");
    }
    const [firstA, firstB] = firstSplit;
    const [topPiece, lowerPiece] =
      polygonAverageY(firstA) < polygonAverageY(firstB) ? [firstA, firstB] : [firstB, firstA];

    const secondSplit = splitPolygonByLine(lowerPiece, cut2Start, cut2End);
    if (secondSplit.length !== 2) {
      throw new Error("Second diagonal cut did not produce two polygons.");
    }
    const [secondA, secondB] = secondSplit;
    const [middlePiece, bottomPiece] =
      polygonAverageY(secondA) < polygonAverageY(secondB) ? [secondA, secondB] : [secondB, secondA];

    const piecePolygons = [topPiece, middlePiece, bottomPiece];

    const MatterBody = Phaser.Physics.Matter.Matter.Body;
    this.game2Pieces = piecePolygons
      .filter((polygon) => polygon.length >= 3)
      .map((polygon, index) => {
        const isBottomPiece = index === 2;
        const physics = piecePhysics[index] ?? piecePhysics[0];
        const centroid = polygonCentroid(polygon);
        const localPolygon = polygon.map((point) => ({
          x: point.x - centroid.x,
          y: point.y - centroid.y
        }));

        const bodyResult = this.matter.add.fromVertices(
          centerX + centroid.x,
          centerY + centroid.y,
          [localPolygon],
          {
            density: pieceDensity,
            friction: physics.friction,
            frictionAir: physics.frictionAir,
            restitution: 0.01,
            isStatic: isBottomPiece
          },
          false,
          0,
          0,
          0
        );
        const body = Array.isArray(bodyResult) ? bodyResult[0] : bodyResult;
        MatterBody.setInertia(body, 3);

        const sprite = this.add.image(centerX, centerY, "samuraiProfile");
        sprite.setDisplaySize(displayWidth, displayHeight);

        const maskGraphics = this.add.graphics();
        maskGraphics.visible = false;
        drawFilledPolygon(maskGraphics, polygon);
        const mask = maskGraphics.createGeometryMask();
        sprite.setMask(mask);

        const piece = {
          body,
          centroid,
          sprite,
          maskGraphics,
          isBottomPiece
        };

        const rotatedCentroid = rotatePoint(piece.centroid, piece.body.angle);
        const spriteX = piece.body.position.x - rotatedCentroid.x;
        const spriteY = piece.body.position.y - rotatedCentroid.y;
        piece.sprite.setPosition(spriteX, spriteY);
        piece.maskGraphics.setPosition(spriteX, spriteY);
        piece.maskGraphics.setRotation(piece.body.angle);

        return piece;
      });

    this.game2AssembledSprite = this.add.image(centerX, centerY, "samuraiProfile");
    this.game2AssembledSprite.setDisplaySize(displayWidth, displayHeight);
    this.game2AssembledSprite.setDepth(10);

    this.time.delayedCall(220, () => {
      if (this.game2AssembledSprite) {
        this.game2AssembledSprite.destroy();
        this.game2AssembledSprite = null;
      }
      this.game2Pieces.forEach((piece) => {
        MatterBody.setVelocity(piece.body, { x: 0, y: 0 });
        MatterBody.setAngularVelocity(piece.body, 0);
      });
    });
  }

  function updateGame2Scene() {
    if (!this.game2Pieces) {
      return;
    }

    this.game2Pieces.forEach((piece) => {
      const rotatedCentroid = rotatePoint(piece.centroid, piece.body.angle);
      const spriteX = piece.body.position.x - rotatedCentroid.x;
      const spriteY = piece.body.position.y - rotatedCentroid.y;
      piece.sprite.setPosition(spriteX, spriteY);
      piece.sprite.setRotation(piece.body.angle);
      piece.maskGraphics.setPosition(spriteX, spriteY);
      piece.maskGraphics.setRotation(piece.body.angle);
    });
  }

  const config = {
    type: Phaser.AUTO,
    parent: "game",
    width: 800,
    height: 900,
    scale: {
      mode: Phaser.Scale.FIT,
      autoCenter: Phaser.Scale.CENTER_BOTH
    },
    physics: {
      default: "matter",
      matter: {
        gravity: {
          y: 0.9
        },
        debug: false
      }
    },
    scene: {
      preload: preloadGame2,
      create: createGame2Scene,
      update: updateGame2Scene
    }
  };

  new Phaser.Game(config);
}

const requestedGame = import.meta.env.VITE_GAME_ENTRY ?? "1";
const gameLaunchers = {
  "1": createGame1,
  "2": createGame2
};

const launchGame = gameLaunchers[requestedGame] ?? createGame1;
launchGame();
