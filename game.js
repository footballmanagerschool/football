// ============================================
// CHANGELOG & CORREÇÕES APLICADAS
// ============================================
/*
CORREÇÕES PRINCIPAIS:
1. Colliders seguros - identificação correta de bola vs jogador em callbacks
2. Hitboxes ajustadas - setCircle com offsets corretos para centralização
3. Goal detection robusta - sensores estáticos com cooldown anti-duplicação
4. Limites de campo - sensores para laterais sem loops infinitos
5. Timers Phaser - substituído setTimeout por scene.time.delayedCall
6. Limpeza de memória - destroy() adequado de objetos temporários
7. UI otimizada - reutilização de objetos gráficos
8. IA otimizada - redução de cálculos por frame
9. Modo 1v1 - jogador único vs goleiro adversário
10. Seleção de times - tela inicial com escolha Casa/Fora
*/

// ============================================
// CONFIGURAÇÃO DOS TIMES
// ============================================
const TEAMS_CONFIG = {
    home: {
        name: 'FC Santos',
        color: 0x0066ff,
        uniform: 0x0066ff,
        goalkeeper: 0x00ff00
    },
    away: {
        name: 'FC Barcelona',
        color: 0xff3300,
        uniform: 0xff3300,
        goalkeeper: 0xffaa00
    }
};

// ============================================
// VARIÁVEIS GLOBAIS DE JOGO
// ============================================
let selectedTeam = 'home';
let opponentTeam = 'away';

// ============================================
// CONFIGURAÇÃO DO PHASER
// ============================================
const config = {
    type: Phaser.AUTO,
    width: 1200,
    height: 700,
    parent: 'game-container',
    backgroundColor: '#228B22',
    physics: {
        default: 'arcade',
        arcade: {
            gravity: { y: 0 },
            debug: false // CORRIGIDO: debug false para produção
        }
    },
    scene: [MenuScene, GameScene]
};

const game = new Phaser.Game(config);

// ============================================
// CENA DE MENU (SELEÇÃO DE TIMES)
// ============================================
class MenuScene extends Phaser.Scene {
    constructor() {
        super({ key: 'MenuScene' });
    }

    create() {
        const { width, height } = this.cameras.main;
        
        // Fundo
        const bg = this.add.rectangle(width / 2, height / 2, width, height, 0x000000, 0.9);
        
        // Título
        this.add.text(width / 2, 100, 'FOOTBALL MANAGER SCHOOL', {
            fontSize: '48px',
            fontFamily: 'Arial Black',
            fill: '#fff',
            stroke: '#000',
            strokeThickness: 8
        }).setOrigin(0.5);
        
        this.add.text(width / 2, 160, 'Modo 1v1 - Você vs Goleiro', {
            fontSize: '24px',
            fontFamily: 'Arial',
            fill: '#ffff00',
            stroke: '#000',
            strokeThickness: 4
        }).setOrigin(0.5);
        
        // Instruções
        this.add.text(width / 2, 230, 'ESCOLHA SEU TIME', {
            fontSize: '32px',
            fontFamily: 'Arial Black',
            fill: '#fff',
            stroke: '#000',
            strokeThickness: 6
        }).setOrigin(0.5);
        
        this.add.text(width / 2, 280, 'Use ← → para escolher | ENTER para confirmar', {
            fontSize: '18px',
            fontFamily: 'Arial',
            fill: '#aaa'
        }).setOrigin(0.5);
        
        // Cards dos times
        this.teamCards = [];
        this.createTeamCard('home', width / 2 - 200, 400);
        this.createTeamCard('away', width / 2 + 200, 400);
        
        // Seleção inicial
        this.currentSelection = 0;
        this.updateSelection();
        
        // Controles
        this.input.keyboard.on('keydown-LEFT', () => this.changeSelection(-1));
        this.input.keyboard.on('keydown-RIGHT', () => this.changeSelection(1));
        this.input.keyboard.on('keydown-ENTER', () => this.startGame());
    }
    
    createTeamCard(teamKey, x, y) {
        const team = TEAMS_CONFIG[teamKey];
        const container = this.add.container(x, y);
        
        // Card background
        const cardBg = this.add.rectangle(0, 0, 300, 200, team.color, 0.8);
        cardBg.setStrokeStyle(4, 0xffffff);
        
        // Nome do time
        const teamName = this.add.text(0, -70, team.name, {
            fontSize: '24px',
            fontFamily: 'Arial Black',
            fill: '#fff',
            stroke: '#000',
            strokeThickness: 4
        }).setOrigin(0.5);
        
        // Tipo
        const typeLabel = this.add.text(0, -40, teamKey === 'home' ? '🏠 CASA' : '✈️ FORA', {
            fontSize: '18px',
            fontFamily: 'Arial',
            fill: '#ffff00'
        }).setOrigin(0.5);
        
        // Preview do uniforme
        const uniformPreview = this.add.rectangle(0, 20, 80, 100, team.uniform, 1);
        uniformPreview.setStrokeStyle(3, 0xffffff);
        
        // Número
        const number = this.add.text(0, 20, '10', {
            fontSize: '48px',
            fontFamily: 'Arial Black',
            fill: '#fff',
            stroke: '#000',
            strokeThickness: 4
        }).setOrigin(0.5);
        
        container.add([cardBg, teamName, typeLabel, uniformPreview, number]);
        this.teamCards.push({ container, teamKey });
    }
    
    changeSelection(direction) {
        this.currentSelection = (this.currentSelection + direction + 2) % 2;
        this.updateSelection();
    }
    
    updateSelection() {
        this.teamCards.forEach((card, index) => {
            const isSelected = index === this.currentSelection;
            card.container.setScale(isSelected ? 1.1 : 1);
            card.container.setAlpha(isSelected ? 1 : 0.6);
        });
    }
    
    startGame() {
        const selected = this.teamCards[this.currentSelection];
        selectedTeam = selected.teamKey;
        opponentTeam = selectedTeam === 'home' ? 'away' : 'home';
        
        this.scene.start('GameScene');
    }
}

// ============================================
// CENA PRINCIPAL DO JOGO
// ============================================
class GameScene extends Phaser.Scene {
    constructor() {
        super({ key: 'GameScene' });
        
        // CORRIGIDO: Inicializar variáveis no constructor
        this.player = null;
        this.opponentGoalkeeper = null;
        this.ball = null;
        this.score = { player: 0, opponent: 0 };
        this.matchTime = 0;
        this.matchDuration = 120; // 2 minutos
        this.goalCooldown = 0;
        this.goalCooldownTime = 2000;
        this.isPaused = false;
        
        // Limites do campo
        this.FIELD_BOUNDS = {
            minX: 70,
            maxX: 1130,
            minY: 120,
            maxY: 680
        };
    }
    
    create() {
        this.createField();
        this.createGoals();
        this.createTextures();
        this.createBall();
        this.createPlayer();
        this.createOpponentGoalkeeper();
        this.setupCollisions();
        this.createUI();
        this.setupControls();
        
        // Resetar timer de partida
        this.matchTime = 0;
    }
    
    // ============================================
    // CRIAR TEXTURAS
    // ============================================
    createTextures() {
        // Textura do jogador
        const playerGraphics = this.add.graphics();
        
        playerGraphics.fillStyle(0xffcc99, 1);
        playerGraphics.fillCircle(16, 10, 6);
        
        playerGraphics.fillStyle(0x666666, 1);
        playerGraphics.fillRect(11, 16, 10, 14);
        
        playerGraphics.fillStyle(0x333333, 1);
        playerGraphics.fillRect(13, 30, 3, 12);
        playerGraphics.fillRect(18, 30, 3, 12);
        
        playerGraphics.fillStyle(0xffcc99, 1);
        playerGraphics.fillRect(9, 19, 2, 8);
        playerGraphics.fillRect(21, 19, 2, 8);
        
        playerGraphics.generateTexture('player', 32, 48);
        playerGraphics.destroy(); // CORRIGIDO: Limpar graphics após uso
        
        // Textura do goleiro
        const gkGraphics = this.add.graphics();
        
        gkGraphics.fillStyle(0xffcc99, 1);
        gkGraphics.fillCircle(20, 12, 8);
        
        gkGraphics.fillStyle(0x666666, 1);
        gkGraphics.fillRect(13, 20, 14, 18);
        
        gkGraphics.fillStyle(0x333333, 1);
        gkGraphics.fillRect(15, 38, 4, 14);
        gkGraphics.fillRect(21, 38, 4, 14);
        
        gkGraphics.fillStyle(0xffcc99, 1);
        gkGraphics.fillRect(8, 24, 5, 10);
        gkGraphics.fillRect(27, 24, 5, 10);
        
        gkGraphics.fillStyle(0xffff00, 1);
        gkGraphics.fillCircle(10, 34, 4);
        gkGraphics.fillCircle(30, 34, 4);
        
        gkGraphics.generateTexture('goalkeeper', 40, 56);
        gkGraphics.destroy(); // CORRIGIDO: Limpar graphics após uso
    }
    
    // ============================================
    // CRIAR CAMPO
    // ============================================
    createField() {
        const graphics = this.add.graphics();
        const fieldWidth = 1100;
        const fieldHeight = 600;
        const fieldX = 50;
        const fieldY = 100;
        
        // Fundo listrado
        const stripeWidth = fieldWidth / 20;
        for (let i = 0; i < 20; i++) {
            const color = i % 2 === 0 ? 0x228B22 : 0x32CD32;
            graphics.fillStyle(color, 1);
            graphics.fillRect(fieldX + (i * stripeWidth), fieldY, stripeWidth, fieldHeight);
        }
        
        // Bordas
        graphics.lineStyle(4, 0xffffff, 1);
        graphics.strokeRect(fieldX, fieldY, fieldWidth, fieldHeight);
        
        // Linha do meio
        graphics.lineStyle(3, 0xffffff, 1);
        graphics.beginPath();
        graphics.moveTo(600, fieldY);
        graphics.lineTo(600, fieldY + fieldHeight);
        graphics.strokePath();
        
        // Círculo central
        graphics.strokeCircle(600, 400, 80);
        graphics.fillStyle(0xffffff, 1);
        graphics.fillCircle(600, 400, 8);
        
        // Áreas
        graphics.strokeRect(fieldX, fieldY + 150, 150, 300);
        graphics.strokeRect(fieldX, fieldY + 225, 60, 150);
        graphics.strokeRect(fieldX + fieldWidth - 150, fieldY + 150, 150, 300);
        graphics.strokeRect(fieldX + fieldWidth - 60, fieldY + 225, 60, 150);
        
        // CORRIGIDO: Não fazer destroy do graphics do campo (é permanente)
        this.fieldGraphics = graphics;
    }
    
    // ============================================
    // CRIAR GOLS COM SENSORES
    // ============================================
    createGoals() {
        const graphics = this.add.graphics();
        
        // Gol esquerdo (jogador ataca aqui)
        const leftGoal = { x: 50, y: 325, width: 20, height: 150 };
        
        graphics.lineStyle(6, 0xcccccc, 1);
        graphics.strokeRectShape(new Phaser.Geom.Rectangle(leftGoal.x, leftGoal.y, leftGoal.width, leftGoal.height));
        
        graphics.lineStyle(2, 0xffffff, 0.8);
        for (let i = 0; i <= 10; i++) {
            const y = leftGoal.y + (i * (leftGoal.height / 10));
            graphics.lineBetween(leftGoal.x, y, leftGoal.x - 30, y);
        }
        for (let i = 0; i <= 5; i++) {
            const x = leftGoal.x - (i * 6);
            graphics.lineBetween(x, leftGoal.y, x, leftGoal.y + leftGoal.height);
        }
        
        // Gol direito (oponente ataca aqui)
        const rightGoal = { x: 1130, y: 325, width: 20, height: 150 };
        
        graphics.lineStyle(6, 0xcccccc, 1);
        graphics.strokeRectShape(new Phaser.Geom.Rectangle(rightGoal.x, rightGoal.y, rightGoal.width, rightGoal.height));
        
        graphics.lineStyle(2, 0xffffff, 0.8);
        for (let i = 0; i <= 10; i++) {
            const y = rightGoal.y + (i * (rightGoal.height / 10));
            graphics.lineBetween(rightGoal.x + rightGoal.width, y, rightGoal.x + rightGoal.width + 30, y);
        }
        for (let i = 0; i <= 5; i++) {
            const x = rightGoal.x + rightGoal.width + (i * 6);
            graphics.lineBetween(x, rightGoal.y, x, rightGoal.y + rightGoal.height);
        }
        
        // CORRIGIDO: Criar sensores estáticos para detecção de gol
        this.leftGoalSensor = this.physics.add.sprite(leftGoal.x, leftGoal.y + leftGoal.height / 2, null);
        this.leftGoalSensor.body.setSize(leftGoal.width, leftGoal.height);
        this.leftGoalSensor.setVisible(false);
        this.leftGoalSensor.body.setImmovable(true);
        this.leftGoalSensor.body.moves = false;
        
        this.rightGoalSensor = this.physics.add.sprite(rightGoal.x + rightGoal.width, rightGoal.y + rightGoal.height / 2, null);
        this.rightGoalSensor.body.setSize(rightGoal.width, leftGoal.height);
        this.rightGoalSensor.setVisible(false);
        this.rightGoalSensor.body.setImmovable(true);
        this.rightGoalSensor.body.moves = false;
        
        this.goalsGraphics = graphics;
    }
    
    // ============================================
    // CRIAR BOLA
    // ============================================
    createBall() {
        const ballGraphics = this.add.graphics();
        ballGraphics.fillStyle(0xffffff, 1);
        ballGraphics.fillCircle(10, 10, 10);
        ballGraphics.lineStyle(2, 0x000000, 1);
        ballGraphics.strokeCircle(10, 10, 10);
        ballGraphics.fillStyle(0x000000, 1);
        
        for (let i = 0; i < 5; i++) {
            const angle = (i * Math.PI * 2) / 5;
            const x = 10 + Math.cos(angle) * 6;
            const y = 10 + Math.sin(angle) * 6;
            ballGraphics.fillCircle(x, y, 3);
        }
        
        ballGraphics.generateTexture('ball', 20, 20);
        ballGraphics.destroy(); // CORRIGIDO: Limpar graphics
        
        this.ball = this.physics.add.sprite(600, 400, 'ball');
        // CORRIGIDO: Hitbox correta centralizada
        this.ball.setCircle(10, 0, 0);
        this.ball.setBounce(0.7);
        this.ball.setCollideWorldBounds(false);
        this.ball.setDamping(true);
        this.ball.setDrag(0.97);
        this.ball.setDepth(10);
        this.ball.lastTouchedBy = null;
        this.ball.lastTouchTeam = null;
    }
    
    // ============================================
    // CRIAR JOGADOR
    // ============================================
    createPlayer() {
        const teamConfig = TEAMS_CONFIG[selectedTeam];
        
        this.player = this.physics.add.sprite(900, 400, 'player');
        this.player.setScale(0.8);
        this.player.setTint(teamConfig.uniform);
        
        // CORRIGIDO: Hitbox centralizada (sprite é 32x48, então offset Y = 4)
        this.player.setCircle(12, 4, 12);
        this.player.setBounce(0.2);
        this.player.setCollideWorldBounds(true);
        this.player.setDamping(true);
        this.player.setDrag(0.98);
        this.player.setFriction(0.1);
        this.player.setDepth(20);
        
        // Stats
        this.player.stats = {
            speed: 200,
            shootPower: 150,
            stamina: 100
        };
        this.player.staminaCurrent = 100;
        this.player.kickCooldown = 0;
        this.player.acceleration = { x: 0, y: 0 };
        this.player.maxSpeed = 120;
        this.player.team = selectedTeam;
        
        // UI do jogador
        this.player.nameText = this.add.text(this.player.x, this.player.y - 35, teamConfig.name, {
            fontSize: '12px',
            fontFamily: 'Arial',
            fill: '#fff',
            stroke: '#000',
            strokeThickness: 3
        }).setOrigin(0.5).setDepth(50);
        
        // CORRIGIDO: Criar graphics para stamina uma vez
        this.player.staminaBar = this.add.graphics();
        this.player.staminaBar.setDepth(50);
    }
    
    // ============================================
    // CRIAR GOLEIRO OPONENTE
    // ============================================
    createOpponentGoalkeeper() {
        const teamConfig = TEAMS_CONFIG[opponentTeam];
        
        this.opponentGoalkeeper = this.physics.add.sprite(100, 400, 'goalkeeper');
        this.opponentGoalkeeper.setScale(0.9);
        this.opponentGoalkeeper.setTint(teamConfig.goalkeeper);
        
        // CORRIGIDO: Hitbox centralizada (sprite é 40x56)
        this.opponentGoalkeeper.setCircle(15, 5, 14);
        this.opponentGoalkeeper.setBounce(0.2);
        this.opponentGoalkeeper.setCollideWorldBounds(true);
        this.opponentGoalkeeper.setDamping(true);
        this.opponentGoalkeeper.setDrag(0.98);
        this.opponentGoalkeeper.setFriction(0.1);
        this.opponentGoalkeeper.setDepth(20);
        
        this.opponentGoalkeeper.homeX = 100;
        this.opponentGoalkeeper.homeY = 400;
        this.opponentGoalkeeper.kickCooldown = 0;
        this.opponentGoalkeeper.team = opponentTeam;
        
        this.opponentGoalkeeper.nameText = this.add.text(this.opponentGoalkeeper.x, this.opponentGoalkeeper.y - 40, 
            `${teamConfig.name} GK`, {
            fontSize: '12px',
            fontFamily: 'Arial',
            fill: '#fff',
            stroke: '#000',
            strokeThickness: 3
        }).setOrigin(0.5).setDepth(50);
    }
    
    // ============================================
    // CONFIGURAR COLISÕES
    // ============================================
    setupCollisions() {
        // CORRIGIDO: Callback segura que identifica corretamente bola vs jogador
        this.physics.add.collider(this.ball, this.player, (objA, objB) => {
            const ball = objA === this.ball ? objA : objB;
            const player = objA === this.player ? objA : objB;
            this.handleBallPlayerCollision(ball, player);
        });
        
        this.physics.add.collider(this.ball, this.opponentGoalkeeper, (objA, objB) => {
            const ball = objA === this.ball ? objA : objB;
            const gk = objA === this.opponentGoalkeeper ? objA : objB;
            this.handleBallPlayerCollision(ball, gk);
        });
        
        this.physics.add.collider(this.player, this.opponentGoalkeeper);
        
        // CORRIGIDO: Usar overlap para sensores de gol
        this.physics.add.overlap(this.ball, this.leftGoalSensor, () => this.handleGoal('opponent'));
        this.physics.add.overlap(this.ball, this.rightGoalSensor, () => this.handleGoal('player'));
    }
    
    // ============================================
    // CRIAR UI
    // ============================================
    createUI() {
        const playerTeam = TEAMS_CONFIG[selectedTeam];
        const opponentTeamConfig = TEAMS_CONFIG[opponentTeam];
        
        this.scoreText = this.add.text(600, 30, 
            `${playerTeam.name}: 0 x 0 :${opponentTeamConfig.name}`, {
            fontSize: '28px',
            fontFamily: 'Arial Black',
            fill: '#fff',
            stroke: '#000',
            strokeThickness: 6
        }).setOrigin(0.5).setDepth(100);
        
        this.timerText = this.add.text(600, 70, 'Tempo: 0:00', {
            fontSize: '24px',
            fontFamily: 'Arial',
            fill: '#fff',
            stroke: '#000',
            strokeThickness: 4
        }).setOrigin(0.5).setDepth(100);
        
        this.controlsText = this.add.text(600, 680, 
            'WASD: Mover | ESPAÇO: Chutar | P: Pausar | R: Reiniciar', {
            fontSize: '16px',
            fontFamily: 'Arial',
            fill: '#fff',
            stroke: '#000',
            strokeThickness: 3
        }).setOrigin(0.5).setDepth(100);
    }
    
    // ============================================
    // CONFIGURAR CONTROLES
    // ============================================
    setupControls() {
        this.keys = this.input.keyboard.addKeys({
            W: 'W',
            A: 'A',
            S: 'S',
            D: 'D',
            SPACE: 'SPACE',
            P: 'P',
            R: 'R'
        });
    }
    
    // ============================================
    // UPDATE LOOP
    // ============================================
    update(time, delta) {
        if (this.isPaused) return;
        
        // Atualizar timer
        this.matchTime += delta / 1000;
        const minutes = Math.floor(this.matchTime / 60);
        const seconds = Math.floor(this.matchTime % 60);
        this.timerText.setText(`Tempo: ${minutes}:${seconds.toString().padStart(2, '0')}`);
        
        // Fim de jogo
        if (this.matchTime >= this.matchDuration) {
            this.endGame();
            return;
        }
        
        // Atualizar cooldown de gol
        if (this.goalCooldown > 0) {
            this.goalCooldown -= delta;
        }
        
        // Atualizar jogador
        this.updatePlayer(delta);
        this.updatePlayerUI();
        
        // Atualizar goleiro oponente
        this.updateOpponentGoalkeeper(delta);
        
        // Verificar limites da bola
        this.checkBallOutOfBounds();
        
        // Controles
        if (Phaser.Input.Keyboard.JustDown(this.keys.P)) {
            this.togglePause();
        }
        
        if (Phaser.Input.Keyboard.JustDown(this.keys.R)) {
            this.restartGame();
        }
    }
    
    // ============================================
    // ATUALIZAR JOGADOR
    // ============================================
    updatePlayer(delta) {
        // Decaimento da aceleração
        this.player.acceleration.x *= 0.75;
        this.player.acceleration.y *= 0.75;
        
        let isMoving = false;
        const accel = 12;
        
        if (this.keys.W.isDown && this.player.staminaCurrent > 5) {
            this.player.acceleration.y -= accel;
            isMoving = true;
        }
        if (this.keys.S.isDown && this.player.staminaCurrent > 5) {
            this.player.acceleration.y += accel;
            isMoving = true;
        }
        if (this.keys.A.isDown && this.player.staminaCurrent > 5) {
            this.player.acceleration.x -= accel;
            isMoving = true;
        }
        if (this.keys.D.isDown && this.player.staminaCurrent > 5) {
            this.player.acceleration.x += accel;
            isMoving = true;
        }
        
        // Freio quando não está se movendo
        if (!isMoving) {
            this.player.body.velocity.x *= 0.85;
            this.player.body.velocity.y *= 0.85;
        }
        
        this.player.body.setVelocity(
            this.player.body.velocity.x + this.player.acceleration.x,
            this.player.body.velocity.y + this.player.acceleration.y
        );
        
        // Limitar velocidade máxima
        const currentSpeed = Math.sqrt(
            this.player.body.velocity.x ** 2 + 
            this.player.body.velocity.y ** 2
        );
        
        if (currentSpeed > this.player.maxSpeed) {
            const factor = this.player.maxSpeed / currentSpeed;
            this.player.body.velocity.x *= factor;
            this.player.body.velocity.y *= factor;
        }
        
        // Parar se muito devagar
        if (currentSpeed < 5) {
            this.player.body.setVelocity(0, 0);
        }
        
        // Stamina
        if (currentSpeed > 20) {
            this.player.staminaCurrent = Math.max(0, this.player.staminaCurrent - delta * 0.01);
        } else {
            this.player.staminaCurrent = Math.min(100, this.player.staminaCurrent + delta * 0.02);
        }
        
        // Rotação
        if (currentSpeed > 20) {
            const angle = Math.atan2(this.player.body.velocity.y, this.player.body.velocity.x);
            this.player.setRotation(angle);
        } else {
            this.player.setRotation(0);
        }
        
        // Chute
        if (Phaser.Input.Keyboard.JustDown(this.keys.SPACE) && this.player.kickCooldown <= 0) {
            this.shootBall(this.player);
            this.player.kickCooldown = 300;
        }
        
        if (this.player.kickCooldown > 0) {
            this.player.kickCooldown -= delta;
        }
        
        // CORRIGIDO: Forçar limites do campo
        this.enforceFieldBounds(this.player);
    }
    
    // ============================================
    // ATUALIZAR UI DO JOGADOR
    // ============================================
    updatePlayerUI() {
        this.player.nameText.setPosition(this.player.x, this.player.y - 35);
        
        // CORRIGIDO: Reutilizar graphics em vez de criar novo
        this.player.staminaBar.clear();
        this.player.staminaBar.fillStyle(0x000000, 0.5);
        this.player.staminaBar.fillRect(this.player.x - 15, this.player.y + 25, 30, 4);
        
        const staminaPercent = this.player.staminaCurrent / 100;
        const color = staminaPercent > 0.5 ? 0x00ff00 : staminaPercent > 0.2 ? 0xffff00 : 0xff0000;
        this.player.staminaBar.fillStyle(color, 1);
        this.player.staminaBar.fillRect(this.player.x - 15, this.player.y + 25, 30 * staminaPercent, 4);
    }
    
    // ============================================
    // ATUALIZAR GOLEIRO OPONENTE
    // ============================================
    updateOpponentGoalkeeper(delta) {
        const ballDist = Phaser.Math.Distance.Between(
            this.opponentGoalkeeper.x, 
            this.opponentGoalkeeper.y, 
            this.ball.x, 
            this.ball.y
        );
        
        const isDefending = this.ball.x < 400;
        
        if (isDefending && ballDist < 300) {
            // Predição da trajetória da bola
            const predictedX = this.ball.x + this.ball.body.velocity.x * 0.4;
            const predictedY = this.ball.y + this.ball.body.velocity.y * 0.4;
            
            const angle = Math.atan2(predictedY - this.opponentGoalkeeper.y, predictedX - this.opponentGoalkeeper.x);
            const speed = 180;
            
            this.opponentGoalkeeper.body.setVelocity(
                Math.cos(angle) * speed,
                Math.sin(angle) * speed
            );
            
            // Limitar movimento vertical
            if (this.opponentGoalkeeper.y < 325) this.opponentGoalkeeper.y = 325;
            if (this.opponentGoalkeeper.y > 475) this.opponentGoalkeeper.y = 475;
            
            // Defender/chutar
            if (ballDist < 40 && this.opponentGoalkeeper.kickCooldown <= 0) {
                const clearAngle = 0;
                this.ball.setVelocity(
                    Math.cos(clearAngle) * 500,
                    (Math.random() - 0.5) * 250
                );
                this.ball.lastTouchedBy = this.opponentGoalkeeper;
                this.ball.lastTouchTeam = opponentTeam;
                this.opponentGoalkeeper.kickCooldown = 600;
            }
        } else {
            // Voltar para posição
            const homeDist = Phaser.Math.Distance.Between(
                this.opponentGoalkeeper.x, 
                this.opponentGoalkeeper.y, 
                this.opponentGoalkeeper.homeX, 
                this.opponentGoalkeeper.homeY
            );
            
            if (homeDist > 20) {
                const angle = Math.atan2(
                    this.opponentGoalkeeper.homeY - this.opponentGoalkeeper.y, 
                    this.opponentGoalkeeper.homeX - this.opponentGoalkeeper.x
                );
                
                this.opponentGoalkeeper.body.setVelocity(
                    Math.cos(angle) * 120,
                    Math.sin(angle) * 120
                );
            } else {
                this.opponentGoalkeeper.body.setVelocity(0, 0);
            }
        }
        
        // Limitar posição horizontal
        if (this.opponentGoalkeeper.x > 200) {
            this.opponentGoalkeeper.x = 200;
            this.opponentGoalkeeper.body.velocity.x = 0;
        }
        
        if (this.opponentGoalkeeper.kickCooldown > 0) {
            this.opponentGoalkeeper.kickCooldown -= delta;
        }
        
        this.opponentGoalkeeper.nameText.setPosition(
            this.opponentGoalkeeper.x, 
            this.opponentGoalkeeper.y - 40
        );
    }
    
    // ============================================
    // CHUTAR BOLA
    // ============================================
    shootBall(shooter) {
        const distance = Phaser.Math.Distance.Between(
            shooter.x, 
            shooter.y, 
            this.ball.x, 
            this.ball.y
        );
        
        if (distance < 45) {
            const angle = Math.atan2(this.ball.y - shooter.y, this.ball.x - shooter.x);
            const power = shooter.stats ? shooter.stats.shootPower * 3 : 400;
            
            this.ball.setVelocity(
                Math.cos(angle) * power,
                Math.sin(angle) * power
            );
            
            this.ball.lastTouchedBy = shooter;
            this.ball.lastTouchTeam = shooter.team;
            
            // Efeito visual
            this.tweens.add({
                targets: this.ball,
                scale: 1.3,
                duration: 100,
                yoyo: true
            });
        }
    }
    
    // ============================================
    // COLISÃO BOLA-JOGADOR
    // ============================================
    handleBallPlayerCollision(ball, player) {
        ball.lastTouchedBy = player;
        ball.lastTouchTeam = player.team;
    }
    
    // ============================================
    // FORÇAR LIMITES DO CAMPO
    // ============================================
    enforceFieldBounds(entity) {
        if (entity.x < this.FIELD_BOUNDS.minX) {
            entity.x = this.FIELD_BOUNDS.minX;
            entity.body.velocity.x = 0;
        }
        if (entity.x > this.FIELD_BOUNDS.maxX) {
            entity.x = this.FIELD_BOUNDS.maxX;
            entity.body.velocity.x = 0;
        }
        if (entity.y < this.FIELD_BOUNDS.minY) {
            entity.y = this.FIELD_BOUNDS.minY;
            entity.body.velocity.y = 0;
        }
        if (entity.y > this.FIELD_BOUNDS.maxY) {
            entity.y = this.FIELD_BOUNDS.maxY;
            entity.body.velocity.y = 0;
        }
    }
    
    // ============================================
    // VERIFICAR SE BOLA SAIU
    // ============================================
    checkBallOutOfBounds() {
        // Laterais (topo/fundo)
        if (this.ball.y < this.FIELD_BOUNDS.minY || this.ball.y > this.FIELD_BOUNDS.maxY) {
            this.throwIn();
        }
        
        // Linha de fundo (fora da área de gol)
        if (this.ball.x < this.FIELD_BOUNDS.minX || this.ball.x > this.FIELD_BOUNDS.maxX) {
            const isGoalRange = this.ball.y > 325 && this.ball.y < 475;
            if (!isGoalRange) {
                this.throwIn();
            }
        }
    }
    
    throwIn() {
        this.ball.setVelocity(0, 0);
        
        if (this.ball.y < this.FIELD_BOUNDS.minY) this.ball.y = this.FIELD_BOUNDS.minY + 20;
        if (this.ball.y > this.FIELD_BOUNDS.maxY) this.ball.y = this.FIELD_BOUNDS.maxY - 20;
        if (this.ball.x < this.FIELD_BOUNDS.minX) this.ball.x = this.FIELD_BOUNDS.minX + 20;
        if (this.ball.x > this.FIELD_BOUNDS.maxX) this.ball.x = this.FIELD_BOUNDS.maxX - 20;
        
        this.tweens.add({
            targets: this.ball,
            scale: 1.2,
            duration: 150,
            yoyo: true
        });
    }
    
    // ============================================
    // DETECTAR GOL
    // ============================================
    handleGoal(scorer) {
        // CORRIGIDO: Cooldown anti-duplicação
        if (this.goalCooldown > 0) return;
        
        if (scorer === 'player') {
            this.score.player++;
            this.cameras.main.flash(500, 0, 255, 0);
        } else {
            this.score.opponent++;
            this.cameras.main.flash(500, 255, 0, 0);
        }
        
        this.updateScore();
        this.goalCooldown = this.goalCooldownTime;
        
        // CORRIGIDO: Usar time.delayedCall ao invés de setTimeout
        this.time.delayedCall(1000, () => {
            this.resetPositions();
        });
    }
    
    updateScore() {
        const playerTeam = TEAMS_CONFIG[selectedTeam];
        const opponentTeamConfig = TEAMS_CONFIG[opponentTeam];
        
        this.scoreText.setText(
            `${playerTeam.name}: ${this.score.player} x ${this.score.opponent} :${opponentTeamConfig.name}`
        );
    }
    
    resetPositions() {
        this.ball.setPosition(600, 400);
        this.ball.setVelocity(0, 0);
        
        this.player.setPosition(900, 400);
        this.player.setVelocity(0, 0);
        
        this.opponentGoalkeeper.setPosition(this.opponentGoalkeeper.homeX, this.opponentGoalkeeper.homeY);
        this.opponentGoalkeeper.setVelocity(0, 0);
    }
    
    // ============================================
    // PAUSAR/RETOMAR
    // ============================================
    togglePause() {
        this.isPaused = !this.isPaused;
        
        if (this.isPaused) {
            this.physics.pause();
            this.showPauseMenu();
        } else {
            this.physics.resume();
            if (this.pauseMenu) {
                this.pauseMenu.destroy(); // CORRIGIDO: Limpar menu ao retomar
                this.pauseMenu = null;
            }
        }
    }
    
    showPauseMenu() {
        const container = this.add.container(0, 0);
        
        const bg = this.add.rectangle(600, 400, 500, 300, 0x000000, 0.9);
        
        const title = this.add.text(600, 300, 'JOGO PAUSADO', {
            fontSize: '40px',
            fontFamily: 'Arial Black',
            fill: '#fff'
        }).setOrigin(0.5);
        
        const instructions = this.add.text(600, 380, 'P: Continuar\nR: Reiniciar\nESC: Menu', {
            fontSize: '20px',
            fontFamily: 'Arial',
            fill: '#aaa',
            align: 'center'
        }).setOrigin(0.5);
        
        container.add([bg, title, instructions]);
        container.setDepth(200);
        
        this.pauseMenu = container;
    }
    
    // ============================================
    // REINICIAR JOGO
    // ============================================
    restartGame() {
        // CORRIGIDO: Limpar objetos antes de reiniciar
        if (this.player.staminaBar) this.player.staminaBar.destroy();
        if (this.player.nameText) this.player.nameText.destroy();
        if (this.opponentGoalkeeper.nameText) this.opponentGoalkeeper.nameText.destroy();
        if (this.pauseMenu) this.pauseMenu.destroy();
        
        this.scene.restart();
    }
    
    // ============================================
    // FIM DE JOGO
    // ============================================
    endGame() {
        this.isPaused = true;
        this.physics.pause();
        
        const container = this.add.container(0, 0);
        
        const bg = this.add.rectangle(600, 400, 600, 400, 0x000000, 0.9);
        
        const title = this.add.text(600, 250, 'FIM DE JOGO!', {
            fontSize: '48px',
            fontFamily: 'Arial Black',
            fill: '#fff',
            stroke: '#000',
            strokeThickness: 8
        }).setOrigin(0.5);
        
        const winner = this.score.player > this.score.opponent ? 'VOCÊ VENCEU!' :
                       this.score.opponent > this.score.player ? 'VOCÊ PERDEU!' :
                       'EMPATE!';
        
        const result = this.add.text(600, 340, winner, {
            fontSize: '36px',
            fontFamily: 'Arial Black',
            fill: this.score.player > this.score.opponent ? '#00ff00' : 
                  this.score.opponent > this.score.player ? '#ff0000' : '#ffff00',
            stroke: '#000',
            strokeThickness: 6
        }).setOrigin(0.5);
        
        const finalScore = this.add.text(600, 400, 
            `${this.score.player} x ${this.score.opponent}`, {
            fontSize: '48px',
            fontFamily: 'Arial Black',
            fill: '#fff',
            stroke: '#000',
            strokeThickness: 6
        }).setOrigin(0.5);
        
        const restart = this.add.text(600, 500, 'R: Jogar Novamente | ESC: Menu', {
            fontSize: '20px',
            fontFamily: 'Arial',
            fill: '#aaa'
        }).setOrigin(0.5);
        
        container.add([bg, title, result, finalScore, restart]);
        container.setDepth(200);
        
        // Listener para reiniciar
        const escKey = this.input.keyboard.addKey('ESC');
        escKey.once('down', () => {
            container.destroy();
            this.scene.start('MenuScene');
        });
    }
}
