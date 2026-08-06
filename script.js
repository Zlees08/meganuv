/* ============================================================
   CONFIGURACIÓN GENERAL
   ============================================================ */
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const W = canvas.width;
const H = canvas.height;

const startScreen = document.getElementById('startScreen');
const gameOverScreen = document.getElementById('gameOverScreen');
const winScreen = document.getElementById('winScreen');
const hud = document.getElementById('hud');
const nameInput = document.getElementById('playerNameInput');
const startButton = document.getElementById('startButton');
const retryButton = document.getElementById('retryButton');
const playAgainButton = document.getElementById('playAgainButton');

const nameDisplay = document.getElementById('nameDisplay');
const scoreDisplay = document.getElementById('scoreDisplay');
const livesDisplay = document.getElementById('livesDisplay');
const bossBarContainer = document.getElementById('bossBarContainer');
const bossBarFill = document.getElementById('bossBarFill');
const bossLabel = document.getElementById('bossLabel');

let playerName = "Piloto";
let gameState = 'start'; // 'start' | 'playing' | 'gameover' | 'win'
let animationId = null;
let keys = {};

const HEARTS_TO_BEAT_BOSS = 15;

/* ============================================================
   FONDO DE ESTRELLAS (canvas aparte, fijo)
   ============================================================ */
const starCanvas = document.getElementById('stars');
const starCtx = starCanvas.getContext('2d');
function resizeStars(){
  starCanvas.width = window.innerWidth;
  starCanvas.height = window.innerHeight;
}
resizeStars();
window.addEventListener('resize', resizeStars);

let starField = [];
function initStars(){
  starField = [];
  for (let i=0;i<160;i++){
    starField.push({
      x: Math.random()*starCanvas.width,
      y: Math.random()*starCanvas.height,
      r: Math.random()*1.6+0.4,
      speed: Math.random()*0.6+0.15,
      alpha: Math.random()
    });
  }
}
initStars();
function drawStars(){
  starCtx.clearRect(0,0,starCanvas.width, starCanvas.height);
  starCtx.fillStyle = '#000010';
  starCtx.fillRect(0,0,starCanvas.width, starCanvas.height);
  for (const s of starField){
    s.y += s.speed;
    if (s.y > starCanvas.height) s.y = 0;
    s.alpha += (Math.random()-0.5)*0.05;
    s.alpha = Math.max(0.2, Math.min(1, s.alpha));
    starCtx.beginPath();
    starCtx.fillStyle = `rgba(255,255,255,${s.alpha})`;
    starCtx.arc(s.x, s.y, s.r, 0, Math.PI*2);
    starCtx.fill();
  }
  requestAnimationFrame(drawStars);
}
drawStars();

/* ============================================================
   SONIDO (Web Audio API - sin archivos externos)
   ============================================================ */
let audioCtx = null;
let soundEnabled = true;
const soundToggleButton = document.getElementById('soundToggleButton');

function getAudioCtx(){
  if (!audioCtx){
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === 'suspended') audioCtx.resume();
  return audioCtx;
}

function playTone(freq, duration, type, volume, startTime, freqEnd){
  if (!soundEnabled) return;
  const ac = getAudioCtx();
  const t0 = ac.currentTime + (startTime || 0);
  const osc = ac.createOscillator();
  const gain = ac.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  if (freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(1,freqEnd), t0 + duration);
  gain.gain.setValueAtTime(volume || 0.2, t0);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(ac.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

function playNoiseBurst(duration, volume, filterFreq){
  if (!soundEnabled) return;
  const ac = getAudioCtx();
  const bufferSize = Math.floor(ac.sampleRate * duration);
  const buffer = ac.createBuffer(1, bufferSize, ac.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i=0;i<bufferSize;i++){
    data[i] = (Math.random()*2-1) * (1 - i/bufferSize);
  }
  const noise = ac.createBufferSource();
  noise.buffer = buffer;
  const gain = ac.createGain();
  gain.gain.setValueAtTime(volume || 0.2, ac.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, ac.currentTime + duration);
  const filter = ac.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq || 1200;
  noise.connect(filter).connect(gain).connect(ac.destination);
  noise.start();
}

function playShootSound(){
  playTone(900, 0.09, 'square', 0.07, 0, 1500);
}
function playExplosionSound(){
  playNoiseBurst(0.25, 0.22, 1000);
}
function playDamageSound(){
  playTone(200, 0.28, 'sawtooth', 0.22, 0, 60);
}
function playBossHitSound(){
  playTone(300, 0.1, 'square', 0.12, 0, 150);
}
function playBossAppearSound(){
  playTone(90, 1.1, 'sawtooth', 0.16, 0, 260);
  playTone(45, 1.3, 'square', 0.1, 0.05, 160);
}
function playWinSound(){
  const notes = [523.25, 659.25, 783.99, 1046.50];
  notes.forEach((n,i) => playTone(n, 0.32, 'triangle', 0.22, i*0.24));
}
function playGameOverSound(){
  const notes = [420, 360, 300, 200];
  notes.forEach((n,i) => playTone(n, 0.38, 'sawtooth', 0.2, i*0.3));
}

soundToggleButton.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  soundToggleButton.textContent = soundEnabled ? '🔊 Sonido: ACTIVADO' : '🔇 Sonido: DESACTIVADO';
  if (soundEnabled) getAudioCtx();
});

/* ============================================================
   JUGADOR (NAVE AZUL)
   ============================================================ */
function createPlayer(){
  return {
    x: W/2 - 22,
    y: H - 90,
    width: 44,
    height: 46,
    speed: 5.5,
    lives: 5,
    invincible: 0, // frames de invencibilidad tras recibir daño
    cooldown: 0
  };
}
let player = createPlayer();

function drawPlayer(p){
  ctx.save();
  const cx = p.x + p.width/2;
  const cy = p.y + p.height/2;

  // Parpadeo si es invencible
  if (p.invincible > 0 && Math.floor(p.invincible/4)%2===0){
    ctx.globalAlpha = 0.35;
  }

  // Estela del motor
  const flameLen = 10 + Math.random()*8;
  const flameGrad = ctx.createLinearGradient(cx, p.y+p.height, cx, p.y+p.height+flameLen);
  flameGrad.addColorStop(0, 'rgba(120,200,255,0.9)');
  flameGrad.addColorStop(1, 'rgba(120,200,255,0)');
  ctx.fillStyle = flameGrad;
  ctx.beginPath();
  ctx.moveTo(cx-6, p.y+p.height-4);
  ctx.lineTo(cx+6, p.y+p.height-4);
  ctx.lineTo(cx, p.y+p.height+flameLen);
  ctx.closePath();
  ctx.fill();

  // Cuerpo de la nave (azul)
  ctx.shadowColor = '#2288ff';
  ctx.shadowBlur = 18;
  const bodyGrad = ctx.createLinearGradient(p.x, p.y, p.x, p.y+p.height);
  bodyGrad.addColorStop(0, '#9ed8ff');
  bodyGrad.addColorStop(0.5, '#2288ff');
  bodyGrad.addColorStop(1, '#0a4fbf');
  ctx.fillStyle = bodyGrad;

  ctx.beginPath();
  ctx.moveTo(cx, p.y);                              // nariz
  ctx.lineTo(p.x + p.width, p.y + p.height*0.75);    // ala derecha
  ctx.lineTo(p.x + p.width*0.65, p.y + p.height);    // cola derecha
  ctx.lineTo(cx, p.y + p.height*0.82);               // centro trasero
  ctx.lineTo(p.x + p.width*0.35, p.y + p.height);    // cola izquierda
  ctx.lineTo(p.x, p.y + p.height*0.75);              // ala izquierda
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#dff3ff';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Cabina
  ctx.shadowBlur = 8;
  ctx.fillStyle = '#e8fbff';
  ctx.beginPath();
  ctx.ellipse(cx, p.y + p.height*0.42, 6, 9, 0, 0, Math.PI*2);
  ctx.fill();

  ctx.restore();
}

/* ============================================================
   RAYOS DE LUZ (disparos del jugador)
   ============================================================ */
let bullets = [];
function shootBullet(){
  if (player.cooldown > 0) return;
  player.cooldown = 12;
  playShootSound();
  bullets.push({
    x: player.x + player.width/2 - 3,
    y: player.y,
    width: 6,
    height: 22,
    speed: 10
  });
}
function drawBullet(b){
  ctx.save();
  ctx.shadowColor = '#aeefff';
  ctx.shadowBlur = 20;
  const grad = ctx.createLinearGradient(b.x, b.y, b.x, b.y+b.height);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.5, 'rgba(150,220,255,0.9)');
  grad.addColorStop(1, 'rgba(80,160,255,0.2)');
  ctx.fillStyle = grad;
  ctx.fillRect(b.x, b.y, b.width, b.height);
  ctx.restore();
}

/* ============================================================
   CORAZONES ESTILO "PIXEL ART" (MINECRAFT)
   Patrón de 8x8: 0 vacío, 1 rojo claro, 2 rojo oscuro (borde)
   ============================================================ */
const HEART_PATTERN = [
  [0,1,1,0,0,1,1,0],
  [1,2,2,1,1,2,2,1],
  [1,2,2,2,2,2,2,1],
  [1,2,2,2,2,2,2,1],
  [0,1,2,2,2,2,1,0],
  [0,0,1,2,2,1,0,0],
  [0,0,0,1,1,0,0,0],
  [0,0,0,0,0,0,0,0]
];

function drawPixelHeart(x, y, pixelSize, colorLight, colorDark, glow, glowColor){
  ctx.save();
  if (glow){
    ctx.shadowColor = glowColor || colorLight;
    ctx.shadowBlur = glow;
  }
  for (let row=0; row<8; row++){
    for (let col=0; col<8; col++){
      const val = HEART_PATTERN[row][col];
      if (val === 0) continue;
      ctx.fillStyle = val === 1 ? colorLight : colorDark;
      ctx.fillRect(
        x + col*pixelSize,
        y + row*pixelSize,
        pixelSize+0.5,
        pixelSize+0.5
      );
    }
  }
  ctx.restore();
}

/* ============================================================
   ENEMIGOS (corazones normales)
   ============================================================ */
let enemies = [];
let enemySpawnTimer = 0;
let enemySpawnInterval = 70; // frames
let heartsDefeated = 0;

function spawnEnemy(){
  const pixelSize = 5.5;
  enemies.push({
    x: Math.random()*(W - pixelSize*8),
    y: -pixelSize*8,
    pixelSize: pixelSize,
    speed: 1.3 + Math.random()*1.4 + heartsDefeated*0.02,
    wobble: Math.random()*Math.PI*2,
    wobbleSpeed: 0.03 + Math.random()*0.02,
    scalePhase: Math.random()*Math.PI*2,
    hp: 1
  });
}

function drawEnemy(e){
  const size = e.pixelSize * 8;
  const pulse = 1 + Math.sin(e.scalePhase) * 0.08;
  ctx.save();
  ctx.translate(e.x + size/2, e.y + size/2);
  ctx.scale(pulse, pulse);
  ctx.translate(-size/2, -size/2);
  drawPixelHeart(0, 0, e.pixelSize, '#ff5577', '#c4102e', 12, '#ff3355');
  ctx.restore();
}

/* ============================================================
   PARTÍCULAS DE EXPLOSIÓN
   ============================================================ */
let particles = [];
function spawnExplosion(x, y, color){
  for (let i=0;i<14;i++){
    const angle = Math.random()*Math.PI*2;
    const speed = Math.random()*3+1;
    particles.push({
      x, y,
      vx: Math.cos(angle)*speed,
      vy: Math.sin(angle)*speed,
      life: 28 + Math.random()*10,
      maxLife: 38,
      color: color
    });
  }
}
function updateParticles(){
  for (let i=particles.length-1;i>=0;i--){
    const p = particles[i];
    p.x += p.vx; p.y += p.vy;
    p.vx *= 0.96; p.vy *= 0.96;
    p.life--;
    if (p.life <= 0) particles.splice(i,1);
  }
}
function drawParticles(){
  for (const p of particles){
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life/p.maxLife);
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color;
    ctx.shadowBlur = 8;
    ctx.beginPath();
    ctx.arc(p.x, p.y, 2.5, 0, Math.PI*2);
    ctx.fill();
    ctx.restore();
  }
}

/* ============================================================
   JEFE FINAL (corazón gigante y llamativo)
   ============================================================ */
let boss = null;
let bossBullets = [];
let bossActive = false;
let bossDefeated = false;

function spawnBoss(){
  bossActive = true;
  boss = {
    x: W/2 - 60,
    y: -140,
    targetY: 60,
    pixelSize: 15,
    hp: 40,
    maxHp: 40,
    phase: 0,
    shootTimer: 0,
    dir: 1,
    hueShift: 0
  };
  bossBarContainer.style.display = 'block';
  bossLabel.style.display = 'block';
  playBossAppearSound();
}

function drawBoss(b){
  const size = b.pixelSize * 8;
  ctx.save();

  // Aura giratoria detrás del jefe
  ctx.save();
  ctx.translate(b.x + size/2, b.y + size/2);
  ctx.rotate(b.phase*0.02);
  const auraGrad = ctx.createRadialGradient(0,0,10,0,0,size*0.9);
  auraGrad.addColorStop(0, 'rgba(255,80,180,0.55)');
  auraGrad.addColorStop(1, 'rgba(255,80,180,0)');
  ctx.fillStyle = auraGrad;
  ctx.beginPath();
  ctx.arc(0,0,size*0.9,0,Math.PI*2);
  ctx.fill();
  ctx.restore();

  // Color cambiante (llamativo)
  const hue = (b.hueShift) % 360;
  const colorLight = `hsl(${hue}, 100%, 70%)`;
  const colorDark = `hsl(${(hue+20)%360}, 90%, 40%)`;

  const pulse = 1 + Math.sin(b.phase*0.08) * 0.05;
  ctx.translate(b.x + size/2, b.y + size/2);
  ctx.scale(pulse, pulse);
  ctx.translate(-size/2, -size/2);

  drawPixelHeart(0, 0, b.pixelSize, colorLight, colorDark, 30, colorLight);

  ctx.restore();
}

function updateBoss(){
  if (!boss) return;
  boss.phase++;
  boss.hueShift += 1.4;

  // Movimiento de entrada
  if (boss.y < boss.targetY){
    boss.y += 2;
  } else {
    // Movimiento lateral tipo patrulla
    boss.x += boss.dir * 2.2;
    if (boss.x < 30 || boss.x + boss.pixelSize*8 > W-30){
      boss.dir *= -1;
    }
  }

  // Disparo de corazones pequeños hacia el jugador
  boss.shootTimer++;
  const fireRate = Math.max(35, 70 - (boss.maxHp - boss.hp)); // más rápido mientras más daño recibe
  if (boss.shootTimer > fireRate && boss.y >= boss.targetY){
    boss.shootTimer = 0;
    const size = boss.pixelSize*8;
    const bx = boss.x + size/2;
    const by = boss.y + size;
    const angleToPlayer = Math.atan2((player.y - by), (player.x - bx));
    bossBullets.push({
      x: bx, y: by,
      vx: Math.cos(angleToPlayer)*3.2,
      vy: Math.sin(angleToPlayer)*3.2,
      size: 14
    });
  }

  bossBarFill.style.width = Math.max(0,(boss.hp/boss.maxHp)*100) + '%';
}

function drawBossBullet(b){
  ctx.save();
  ctx.shadowColor = '#ff3388';
  ctx.shadowBlur = 14;
  drawPixelHeart(b.x - b.size/2, b.y - b.size/2, b.size/8, '#ff4477', '#aa1144');
  ctx.restore();
}

/* ============================================================
   ENTRADAS DE TECLADO
   ============================================================ */
window.addEventListener('keydown', (e) => {
  keys[e.code] = true;
  if (e.code === 'Space') e.preventDefault();
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
});

/* ============================================================
   ACTUALIZACIÓN DE JUGADOR / DISPAROS
   ============================================================ */
function updatePlayer(){
  if (keys['ArrowLeft'] && player.x > 0) player.x -= player.speed;
  if (keys['ArrowRight'] && player.x < W - player.width) player.x += player.speed;
  if (keys['ArrowUp'] && player.y > 0) player.y -= player.speed;
  if (keys['ArrowDown'] && player.y < H - player.height) player.y += player.speed;
  if (keys['Space']) shootBullet();

  if (player.cooldown > 0) player.cooldown--;
  if (player.invincible > 0) player.invincible--;
}

function updateBullets(){
  for (let i=bullets.length-1;i>=0;i--){
    bullets[i].y -= bullets[i].speed;
    if (bullets[i].y + bullets[i].height < 0) bullets.splice(i,1);
  }
}

function updateBossBullets(){
  for (let i=bossBullets.length-1;i>=0;i--){
    const b = bossBullets[i];
    b.x += b.vx; b.y += b.vy;
    if (b.y > H+30 || b.y < -30 || b.x < -30 || b.x > W+30){
      bossBullets.splice(i,1);
    }
  }
}

/* ============================================================
   COLISIONES
   ============================================================ */
function rectsOverlap(ax, ay, aw, ah, bx, by, bw, bh){
  return ax < bx+bw && ax+aw > bx && ay < by+bh && ay+ah > by;
}

function checkCollisions(){
  const size = player.width;

  // Balas del jugador vs corazones normales
  for (let i=enemies.length-1;i>=0;i--){
    const e = enemies[i];
    const eSize = e.pixelSize*8;
    for (let j=bullets.length-1;j>=0;j--){
      const b = bullets[j];
      if (rectsOverlap(b.x,b.y,b.width,b.height, e.x,e.y,eSize,eSize)){
        spawnExplosion(e.x+eSize/2, e.y+eSize/2, '#ff5577');
        playExplosionSound();
        enemies.splice(i,1);
        bullets.splice(j,1);
        heartsDefeated++;
        updateScoreDisplay();
        break;
      }
    }
  }

  // Balas del jugador vs jefe
  if (boss){
    const size2 = boss.pixelSize*8;
    for (let j=bullets.length-1;j>=0;j--){
      const b = bullets[j];
      if (rectsOverlap(b.x,b.y,b.width,b.height, boss.x,boss.y,size2,size2)){
        boss.hp--;
        spawnExplosion(b.x, b.y, '#ffaadd');
        playBossHitSound();
        bullets.splice(j,1);
        if (boss.hp <= 0){
          spawnExplosion(boss.x+size2/2, boss.y+size2/2, '#ff66aa');
          winGame();
          return;
        }
      }
    }
  }

  // Corazones normales vs jugador
  for (let i=enemies.length-1;i>=0;i--){
    const e = enemies[i];
    const eSize = e.pixelSize*8;
    if (rectsOverlap(player.x,player.y,size,player.height, e.x,e.y,eSize,eSize)){
      enemies.splice(i,1);
      spawnExplosion(e.x+eSize/2, e.y+eSize/2, '#ff5577');
      damagePlayer();
    } else if (e.y > H){
      enemies.splice(i,1); // se pasó de largo
    }
  }

  // Balas del jefe vs jugador
  for (let i=bossBullets.length-1;i>=0;i--){
    const bb = bossBullets[i];
    if (rectsOverlap(player.x,player.y,size,player.height, bb.x-bb.size/2, bb.y-bb.size/2, bb.size, bb.size)){
      bossBullets.splice(i,1);
      spawnExplosion(bb.x, bb.y, '#ff4477');
      damagePlayer();
    }
  }

  // Jefe choca directo con jugador
  if (boss){
    const size2 = boss.pixelSize*8;
    if (rectsOverlap(player.x,player.y,size,player.height, boss.x,boss.y,size2,size2)){
      damagePlayer();
    }
  }
}

function damagePlayer(){
  if (player.invincible > 0) return;
  player.lives--;
  player.invincible = 70;
  playDamageSound();
  updateLivesDisplay();
  if (player.lives <= 0){
    gameOver();
  }
}

/* ============================================================
   HUD
   ============================================================ */
function updateLivesDisplay(){
  let hearts = '';
  for (let i=0;i<player.lives;i++) hearts += '❤️';
  if (player.lives <= 0) hearts = '💔';
  livesDisplay.textContent = 'Vidas: ' + hearts;
}
function updateScoreDisplay(){
  scoreDisplay.textContent = 'Corazones derrotados: ' + heartsDefeated;
}

/* ============================================================
   BUCLE PRINCIPAL
   ============================================================ */
function gameLoop(){
  if (gameState !== 'playing') return;

  ctx.clearRect(0,0,W,H);

  // Spawn de enemigos normales (se detiene cuando el jefe aparece)
  if (!bossActive){
    enemySpawnTimer++;
    if (enemySpawnTimer > enemySpawnInterval){
      enemySpawnTimer = 0;
      spawnEnemy();
      if (enemySpawnInterval > 30) enemySpawnInterval -= 0.6;
    }
    if (heartsDefeated >= HEARTS_TO_BEAT_BOSS){
      spawnBoss();
    }
  }

  // Actualizar entidades
  updatePlayer();
  updateBullets();

  for (const e of enemies){
    e.y += e.speed;
    e.wobble += e.wobbleSpeed;
    e.x += Math.sin(e.wobble) * 0.6;
    e.scalePhase += 0.12;
  }

  if (boss) updateBoss();
  updateBossBullets();
  updateParticles();

  checkCollisions();
  if (gameState !== 'playing') { return; } // se ganó o perdió durante colisiones

  // Dibujar
  for (const e of enemies) drawEnemy(e);
  for (const b of bullets) drawBullet(b);
  if (boss) drawBoss(boss);
  for (const bb of bossBullets) drawBossBullet(bb);
  drawParticles();
  drawPlayer(player);

  animationId = requestAnimationFrame(gameLoop);
}

/* ============================================================
   ESTADOS DEL JUEGO
   ============================================================ */
function startGame(){
  getAudioCtx(); // habilita el audio tras la interacción del usuario

  const typed = nameInput.value.trim();
  playerName = typed.length > 0 ? typed : 'Piloto';

  // Reiniciar todo
  player = createPlayer();
  bullets = [];
  enemies = [];
  bossBullets = [];
  particles = [];
  boss = null;
  bossActive = false;
  bossDefeated = false;
  heartsDefeated = 0;
  enemySpawnTimer = 0;
  enemySpawnInterval = 70;
  keys = {};

  nameDisplay.textContent = 'Piloto: ' + playerName;
  updateScoreDisplay();
  updateLivesDisplay();
  bossBarContainer.style.display = 'none';
  bossLabel.style.display = 'none';

  startScreen.style.display = 'none';
  gameOverScreen.style.display = 'none';
  winScreen.style.display = 'none';
  hud.style.display = 'flex';

  gameState = 'playing';
  if (animationId) cancelAnimationFrame(animationId);
  gameLoop();
}

function gameOver(){
  gameState = 'gameover';
  hud.style.display = 'none';
  bossBarContainer.style.display = 'none';
  bossLabel.style.display = 'none';
  gameOverScreen.style.display = 'flex';
  playGameOverSound();
}

function winGame(){
  gameState = 'win';
  hud.style.display = 'none';
  bossBarContainer.style.display = 'none';
  bossLabel.style.display = 'none';
  winScreen.style.display = 'flex';
  playWinSound();
}

/* ============================================================
   EVENTOS DE BOTONES
   ============================================================ */
startButton.addEventListener('click', startGame);
nameInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') startGame();
});
retryButton.addEventListener('click', () => {
  // Reinicia el juego por completo, volviendo a pedir nombre
  gameOverScreen.style.display = 'none';
  startScreen.style.display = 'flex';
  nameInput.value = playerName;
  nameInput.focus();
});
playAgainButton.addEventListener('click', () => {
  winScreen.style.display = 'none';
  startScreen.style.display = 'flex';
  nameInput.value = playerName;
  nameInput.focus();
});
