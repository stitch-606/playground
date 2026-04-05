const mazeCanvas = document.getElementById('mazeCanvas');
const mazeContainer = document.getElementById('mazeContainer');
const startButton = document.getElementById('startMazeBtn');
const diffSelect = document.getElementById('diffSelect');
const messageContainer = document.getElementById('Message-Container');
const movesLabel = document.getElementById('moves');
const okButton = document.getElementById('okBtn');
const view = document.getElementById('view');

let maze;
let renderer;
let player;
let cellSize;
let difficulty = 10;
let endRotation = 0;
let animationStarted = false;
let playerImage;
let finishImage;

// Progression system
const PROGRESSION_REQUIREMENTS = {
  10: { name: 'Easy', winsRequired: 5, unlocksLevel: 15 },
  15: { name: 'Medium', winsRequired: 4, unlocksLevel: 25 },
  25: { name: 'Hard', winsRequired: 3, unlocksLevel: 38 },
  38: { name: 'Extreme', winsRequired: 0, unlocksLevel: null }
};

function initializeProgression() {
  const progression = localStorage.getItem('mazeProgression');
  if (!progression) {
    const defaultProgression = {
      10: { wins: 0, unlocked: true },
      15: { wins: 0, unlocked: false },
      25: { wins: 0, unlocked: false },
      38: { wins: 0, unlocked: false }
    };
    localStorage.setItem('mazeProgression', JSON.stringify(defaultProgression));
  }
}

function getProgression() {
  return JSON.parse(localStorage.getItem('mazeProgression'));
}

function setProgression(progression) {
  localStorage.setItem('mazeProgression', JSON.stringify(progression));
}

function addWin(difficultyLevel) {
  const progression = getProgression();
  progression[difficultyLevel].wins += 1;
  
  const requirements = PROGRESSION_REQUIREMENTS[difficultyLevel];
  if (requirements.unlocksLevel && progression[difficultyLevel].wins >= requirements.winsRequired) {
    progression[requirements.unlocksLevel].unlocked = true;
  }
  
  setProgression(progression);
}

function updateDifficultySelector() {
  const progression = getProgression();
  const options = diffSelect.querySelectorAll('option');
  
  options.forEach(option => {
    const level = parseInt(option.value, 10);
    const isUnlocked = progression[level].unlocked;
    const wins = progression[level].wins;
    const requirements = PROGRESSION_REQUIREMENTS[level];
    
    let displayText = requirements.name;
    if (!isUnlocked && requirements.winsRequired > 0) {
      const nextLevel = Object.values(PROGRESSION_REQUIREMENTS).find(r => r.unlocksLevel === level);
      if (nextLevel) {
        const winsNeeded = nextLevel.winsRequired - wins;
        displayText = `${requirements.name} (Locked - Win ${winsNeeded} more ${nextLevel.name})`;
      }
    } else {
      displayText = `${requirements.name} (${wins}/${requirements.winsRequired} wins)`;
    }
    
    option.textContent = displayText;
    option.disabled = !isUnlocked;
  });
}

function rand(max) {
  return Math.floor(Math.random() * max);
}

function shuffle(array) {
  for (let i = array.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [array[i], array[j]] = [array[j], array[i]];
  }
  return array;
}

function toggleVisibility(id) {
  const element = document.getElementById(id);
  element.style.visibility = element.style.visibility === 'visible' ? 'hidden' : 'visible';
}

function setCanvasSize() {
  const size = Math.min(view.clientWidth, view.clientHeight);
  const adjustedSize = Math.max(300, size - size * 0.01);
  mazeCanvas.width = adjustedSize;
  mazeCanvas.height = adjustedSize;
  cellSize = Math.floor(mazeCanvas.width / difficulty) || 1;
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = `${src}?${Date.now()}`;
  });
}

function preloadAssets() {
  return Promise.all([
    loadImage('Stitch-Transparent-Images-PNG.png'),
    loadImage('Space-Hole-PNG-Image.png')
  ]).then(([playerImg, finishImg]) => {
    playerImage = playerImg;
    finishImage = finishImg;
  });
}

class Maze {
  constructor(width, height) {
    this.width = width;
    this.height = height;
    this.dirs = ['n', 's', 'e', 'w'];
    this.modDir = {
      n: { x: 0, y: -1, o: 's' },
      s: { x: 0, y: 1, o: 'n' },
      e: { x: 1, y: 0, o: 'w' },
      w: { x: -1, y: 0, o: 'e' }
    };

    this.generate();
  }

  generate() {
    this.createGrid();
    this.defineStartEnd();
    this.carve();
  }

  createGrid() {
    this.mazeMap = new Array(this.width);
    for (let x = 0; x < this.width; x++) {
      this.mazeMap[x] = new Array(this.height);
      for (let y = 0; y < this.height; y++) {
        this.mazeMap[x][y] = {
          n: false,
          s: false,
          e: false,
          w: false,
          visited: false,
          priorPos: null
        };
      }
    }
  }

  defineStartEnd() {
    const choice = rand(4);
    switch (choice) {
      case 0:
        this.start = { x: 0, y: 0 };
        this.end = { x: this.width - 1, y: this.height - 1 };
        break;
      case 1:
        this.start = { x: 0, y: this.height - 1 };
        this.end = { x: this.width - 1, y: 0 };
        break;
      case 2:
        this.start = { x: this.width - 1, y: 0 };
        this.end = { x: 0, y: this.height - 1 };
        break;
      default:
        this.start = { x: this.width - 1, y: this.height - 1 };
        this.end = { x: 0, y: 0 };
        break;
    }
  }

  carve() {
    let pos = { x: 0, y: 0 };
    let cellsVisited = 1;
    let numLoops = 0;
    let maxLoops = 0;
    const numCells = this.width * this.height;

    while (cellsVisited < numCells) {
      this.mazeMap[pos.x][pos.y].visited = true;
      let moved = false;

      if (numLoops >= maxLoops) {
        shuffle(this.dirs);
        maxLoops = Math.round(rand(this.height / 8));
        numLoops = 0;
      }
      numLoops++;

      for (let i = 0; i < this.dirs.length; i++) {
        const direction = this.dirs[i];
        const nx = pos.x + this.modDir[direction].x;
        const ny = pos.y + this.modDir[direction].y;

        if (nx >= 0 && nx < this.width && ny >= 0 && ny < this.height) {
          if (!this.mazeMap[nx][ny].visited) {
            this.mazeMap[pos.x][pos.y][direction] = true;
            this.mazeMap[nx][ny][this.modDir[direction].o] = true;
            this.mazeMap[nx][ny].priorPos = pos;
            pos = { x: nx, y: ny };
            cellsVisited++;
            moved = true;
            break;
          }
        }
      }

      if (!moved) {
        pos = this.mazeMap[pos.x][pos.y].priorPos;
      }
    }
  }

  get map() {
    return this.mazeMap;
  }

  get startCoord() {
    return this.start;
  }

  get endCoord() {
    return this.end;
  }
}

class MazeRenderer {
  constructor(maze, canvas, endSprite = null) {
    this.maze = maze;
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.endSprite = endSprite;
    this.cellSize = Math.floor(canvas.width / maze.width);
    this.rotation = 0;
    this.buffer = null;
    this.prepareBuffer();
  }

  prepareBuffer() {
    const size = this.canvas.width;
    this.buffer = document.createElement('canvas');
    this.buffer.width = size;
    this.buffer.height = size;
    const context = this.buffer.getContext('2d');
    context.clearRect(0, 0, size, size);
    context.strokeStyle = '#ecf0f1';
    context.lineWidth = Math.max(1, this.cellSize / 40);

    const map = this.maze.map;
    for (let x = 0; x < map.length; x++) {
      for (let y = 0; y < map[x].length; y++) {
        this.drawCell(context, x, y, map[x][y]);
      }
    }
  }

  resize(cellSize) {
    this.cellSize = cellSize;
    this.ctx.lineWidth = Math.max(1, this.cellSize / 40);
    this.prepareBuffer();
    this.drawScene();
  }

  drawCell(ctx, xCord, yCord, cell) {
    const x = xCord * this.cellSize;
    const y = yCord * this.cellSize;

    if (!cell.n) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + this.cellSize, y);
      ctx.stroke();
    }
    if (!cell.s) {
      ctx.beginPath();
      ctx.moveTo(x, y + this.cellSize);
      ctx.lineTo(x + this.cellSize, y + this.cellSize);
      ctx.stroke();
    }
    if (!cell.e) {
      ctx.beginPath();
      ctx.moveTo(x + this.cellSize, y);
      ctx.lineTo(x + this.cellSize, y + this.cellSize);
      ctx.stroke();
    }
    if (!cell.w) {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x, y + this.cellSize);
      ctx.stroke();
    }
  }

  drawEndFlag(ctx, coord) {
    const gridSize = 4;
    const fraction = this.cellSize / gridSize - 2;
    let colorSwap = true;

    for (let y = 0; y < gridSize; y++) {
      if (gridSize % 2 === 0) {
        colorSwap = !colorSwap;
      }
      for (let x = 0; x < gridSize; x++) {
        ctx.beginPath();
        ctx.rect(
          coord.x * this.cellSize + x * fraction + 4.5,
          coord.y * this.cellSize + y * fraction + 4.5,
          fraction,
          fraction
        );
        ctx.fillStyle = colorSwap ? 'rgba(0, 0, 0, 0.8)' : 'rgba(255, 255, 255, 0.8)';
        ctx.fill();
        colorSwap = !colorSwap;
      }
    }
  }

  drawEndSprite(ctx, coord) {
    const offsetLeft = this.cellSize / 50;
    const offsetRight = this.cellSize / 25;
    const centerX = coord.x * this.cellSize + offsetLeft + (this.cellSize - offsetRight) / 2;
    const centerY = coord.y * this.cellSize + offsetLeft + (this.cellSize - offsetRight) / 2;

    ctx.save();
    ctx.translate(centerX, centerY);
    ctx.rotate(this.rotation);
    ctx.filter = 'brightness(1.1)';
    ctx.drawImage(
      this.endSprite,
      2,
      2,
      this.endSprite.width,
      this.endSprite.height,
      -(this.cellSize - offsetRight) / 2,
      -(this.cellSize - offsetRight) / 2,
      this.cellSize - offsetRight,
      this.cellSize - offsetRight
    );
    ctx.restore();
  }

  drawScene() {
    const context = this.ctx;
    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    context.drawImage(this.buffer, 0, 0);
    const coord = this.maze.endCoord;
    if (this.endSprite) {
      this.drawEndSprite(context, coord);
    } else {
      this.drawEndFlag(context, coord);
    }
  }
}

class Player {
  constructor(maze, renderer, sprite, onComplete) {
    this.maze = maze;
    this.renderer = renderer;
    this.sprite = sprite;
    this.onComplete = onComplete;
    this.map = maze.map;
    this.currentX = maze.startCoord.x;
    this.currentY = maze.startCoord.y;
    this.targetX = this.currentX;
    this.targetY = this.currentY;
    this.startX = this.currentX;
    this.startY = this.currentY;
    this.progress = 0;
    this.isMoving = false;
    this.moves = 0;
    this.moveSpeed = 0.065;
    this.cellSize = renderer.cellSize;
    this.halfCellSize = this.cellSize / 2;
    this.spriteScale = 0.75;
    this.drawSize = this.cellSize * this.spriteScale;
    this.touchStart = null;
    this.isVictorious = false;
    this.victoryProgress = 0;
    this.victoryRotation = 0;
    this.victorySpeed = 0.0009;
    this.handleKeyDown = this.handleKeyDown.bind(this);
    this.handleTouchStart = this.handleTouchStart.bind(this);
    this.handleTouchEnd = this.handleTouchEnd.bind(this);
    this.bindEvents();
  }

  bindEvents() {
    window.addEventListener('keydown', this.handleKeyDown, false);
    view.addEventListener('touchstart', this.handleTouchStart, { passive: true });
    view.addEventListener('touchend', this.handleTouchEnd, { passive: true });
  }

  unbindEvents() {
    window.removeEventListener('keydown', this.handleKeyDown, false);
    view.removeEventListener('touchstart', this.handleTouchStart, { passive: true });
    view.removeEventListener('touchend', this.handleTouchEnd, { passive: true });
  }

  handleKeyDown(event) {
    if (this.isMoving) return;
    const keyMap = {
      37: { dx: -1, dy: 0 },
      65: { dx: -1, dy: 0 },
      38: { dx: 0, dy: -1 },
      87: { dx: 0, dy: -1 },
      39: { dx: 1, dy: 0 },
      68: { dx: 1, dy: 0 },
      40: { dx: 0, dy: 1 },
      83: { dx: 0, dy: 1 }
    };
    const move = keyMap[event.keyCode];
    if (move) {
      this.tryMove(move.dx, move.dy);
    }
  }

  handleTouchStart(event) {
    if (event.changedTouches.length > 0) {
      const touch = event.changedTouches[0];
      this.touchStart = { x: touch.clientX, y: touch.clientY };
    }
  }

  handleTouchEnd(event) {
    if (!this.touchStart || this.isMoving) return;
    const touch = event.changedTouches[0];
    const dx = touch.clientX - this.touchStart.x;
    const dy = touch.clientY - this.touchStart.y;
    if (Math.hypot(dx, dy) < 20) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      this.tryMove(dx > 0 ? 1 : -1, 0);
    } else {
      this.tryMove(0, dy > 0 ? 1 : -1);
    }
    this.touchStart = null;
  }

  tryMove(dx, dy) {
    const cell = this.map[Math.round(this.currentX)][Math.round(this.currentY)];
    if (!cell) return;
    const directionCheck = dx === -1 ? cell.w : dx === 1 ? cell.e : dy === -1 ? cell.n : cell.s;
    if (directionCheck) {
      this.moves += 1;
      this.startX = this.currentX;
      this.startY = this.currentY;
      this.targetX = this.currentX + dx;
      this.targetY = this.currentY + dy;
      this.progress = 0;
      this.isMoving = true;
    }
  }

  update(delta) {
    if (this.isVictorious) {
      this.victoryProgress += delta * this.victorySpeed;
      this.victoryRotation += delta * 1; // Slower spinning
      if (this.victoryProgress >= 1) {
        this.onComplete(this.moves);
        this.isVictorious = false;
      }
      return;
    }

    if (!this.isMoving) return;
    this.progress += delta * this.moveSpeed;
    if (this.progress >= 1) {
      this.currentX = this.targetX;
      this.currentY = this.targetY;
      this.isMoving = false;
      this.progress = 0;
      this.checkArrival();
      return;
    }
    const lerpX = this.startX + (this.targetX - this.startX) * this.progress;
    const lerpY = this.startY + (this.targetY - this.startY) * this.progress;
    this.currentX = lerpX;
    this.currentY = lerpY;
  }

  checkArrival() {
    const endCoord = this.maze.endCoord;
    if (Math.round(this.currentX) === endCoord.x && Math.round(this.currentY) === endCoord.y) {
      this.isVictorious = true;
      this.victoryProgress = 0;
      this.victoryRotation = 0;
      this.unbindEvents();
    }
  }

  redraw() {
    this.cellSize = this.renderer.cellSize;
    this.halfCellSize = this.cellSize / 2;
    this.drawSize = this.cellSize * this.spriteScale;
    this.currentX = this.maze.startCoord.x;
    this.currentY = this.maze.startCoord.y;
    this.targetX = this.currentX;
    this.targetY = this.currentY;
    this.startX = this.currentX;
    this.startY = this.currentY;
    this.progress = 0;
    this.isMoving = false;
    this.moves = 0;
    this.isVictorious = false;
    this.victoryProgress = 0;
    this.victoryRotation = 0;
    this.drawSprite();
  }

  drawSprite() {
    const ctx = this.renderer.ctx;
    const offset = (this.cellSize - this.drawSize) / 2;
    const centerX = this.currentX * this.cellSize + offset + this.drawSize / 2;
    const centerY = this.currentY * this.cellSize + offset + this.drawSize / 2;

    ctx.save();

    if (this.isVictorious) {
      ctx.translate(centerX, centerY);
      ctx.rotate(this.victoryRotation * Math.PI / 180);
      const scale = 1 - this.victoryProgress;
      ctx.scale(scale, scale);
      ctx.translate(-centerX, -centerY);
    }

    if (this.sprite) {
      ctx.drawImage(
        this.sprite,
        0,
        0,
        this.sprite.width,
        this.sprite.height,
        this.currentX * this.cellSize + offset,
        this.currentY * this.cellSize + offset,
        this.drawSize,
        this.drawSize
      );
    } else {
      ctx.beginPath();
      ctx.fillStyle = 'yellow';
      ctx.arc(
        (this.currentX + 0.5) * this.cellSize,
        (this.currentY + 0.5) * this.cellSize,
        this.halfCellSize - 2,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }

    ctx.restore();
  }
}

function displayVictoryMess(moves) {
  movesLabel.textContent = `You Moved ${moves} Steps.`;
  toggleVisibility('Message-Container');
  okButton.focus();
}

function updateCanvasSize() {
  setCanvasSize();
  if (renderer) {
    renderer.resize(cellSize);
  }
  if (player) {
    player.redraw();
  }
}

function makeMaze() {
  if (player) {
    player.unbindEvents();
    player = null;
  }

  difficulty = parseInt(diffSelect.value, 10) || 10;
  cellSize = Math.floor(mazeCanvas.width / difficulty) || 1;
  maze = new Maze(difficulty, difficulty);
  renderer = new MazeRenderer(maze, mazeCanvas, finishImage);
  player = new Player(maze, renderer, playerImage, displayVictoryMess);
  mazeContainer.style.opacity = '1';

  if (!animationStarted) {
    animationStarted = true;
    requestAnimationFrame(renderLoop);
  }
}

function renderLoop(timestamp) {
  if (renderer) {
    if (!window.lastFrameTime) {
      window.lastFrameTime = timestamp;
    }
    const delta = timestamp - window.lastFrameTime;
    window.lastFrameTime = timestamp;
    endRotation += delta * 0.001;
    renderer.rotation = endRotation;
    renderer.drawScene();
    if (player) {
      player.update(delta);
      player.drawSprite();
    }
  }
  requestAnimationFrame(renderLoop);
}

window.addEventListener('DOMContentLoaded', () => {
  setCanvasSize();
  preloadAssets().then(() => {
    setTimeout(makeMaze, 500);
  }).catch((error) => {
    console.error('Failed to load game assets:', error);
    makeMaze();
  });

  window.addEventListener('resize', updateCanvasSize);
  startButton.addEventListener('click', makeMaze);
  okButton.addEventListener('click', () => {
    toggleVisibility('Message-Container');
    makeMaze();
  });
});
