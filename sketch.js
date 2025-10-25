let spheres = [];
let hexagon;
let isPaused = false;
let config = {
    numSpheres: 50,
    sphereSize: 5,
    variableMass: false,
    wallBounciness: 0.8,
    sphereBounciness: 0.9,
    gravity: 2,
    friction: 0.01,
    airResistance: 0.01,
    rotationSpeed: 0.5,
    velocityMultiplier: 1,
    enableTrails: false,
    borderThickness: 3,
    bgColor: '#1a1a1a'
};

let fpsHistory = [];
let lastFrameTime = 0;

class Sphere {
    constructor(x, y, radius, mass) {
        this.pos = createVector(x, y);
        this.vel = createVector(
            random(-2, 2) * config.velocityMultiplier,
            random(-2, 2) * config.velocityMultiplier
        );
        this.acc = createVector(0, 0);
        this.radius = radius;
        this.mass = mass;
        this.color = color(random(100, 255), random(100, 255), random(100, 255));
        this.trail = [];
    }

    applyForce(force) {
        let f = p5.Vector.div(force, this.mass);
        this.acc.add(f);
    }

    update() {
        this.vel.add(this.acc);
        
        let airResistanceForce = this.vel.copy().mult(-config.airResistance);
        this.vel.add(airResistanceForce);
        
        this.pos.add(this.vel);
        this.acc.mult(0);

        if (config.enableTrails) {
            this.trail.push(this.pos.copy());
            if (this.trail.length > 20) {
                this.trail.shift();
            }
        } else {
            this.trail = [];
        }
    }

    display() {
        if (config.enableTrails && this.trail.length > 1) {
            noFill();
            stroke(this.color);
            strokeWeight(1);
            beginShape();
            for (let pos of this.trail) {
                vertex(pos.x, pos.y);
            }
            endShape();
        }

        fill(this.color);
        noStroke();
        circle(this.pos.x, this.pos.y, this.radius * 2);
    }

    checkCollisionWithSphere(other) {
        let distance = p5.Vector.dist(this.pos, other.pos);
        return distance < this.radius + other.radius;
    }

    resolveCollisionWithSphere(other) {
        let normal = p5.Vector.sub(other.pos, this.pos);
        let distance = normal.mag();
        normal.normalize();

        let overlap = this.radius + other.radius - distance;
        let correction = normal.copy().mult(overlap / 2);
        this.pos.sub(correction);
        other.pos.add(correction);

        let relativeVel = p5.Vector.sub(this.vel, other.vel);
        let velAlongNormal = relativeVel.dot(normal);

        if (velAlongNormal > 0) return;

        let restitution = config.sphereBounciness;
        let impulseScalar = -(1 + restitution) * velAlongNormal;
        impulseScalar /= (1 / this.mass + 1 / other.mass);

        let impulse = normal.copy().mult(impulseScalar);
        this.vel.add(p5.Vector.div(impulse, this.mass));
        other.vel.sub(p5.Vector.div(impulse, other.mass));

        let frictionForce = config.friction;
        this.vel.mult(1 - frictionForce);
        other.vel.mult(1 - frictionForce);
    }
}

class Hexagon {
    constructor(x, y, radius) {
        this.pos = createVector(x, y);
        this.radius = radius;
        this.angle = 0;
        this.vertices = [];
        this.updateVertices();
    }

    updateVertices() {
        this.vertices = [];
        for (let i = 0; i < 6; i++) {
            let angle = this.angle + (TWO_PI / 6) * i;
            let x = this.pos.x + cos(angle) * this.radius;
            let y = this.pos.y + sin(angle) * this.radius;
            this.vertices.push(createVector(x, y));
        }
    }

    rotate(speed) {
        this.angle += speed / 60;
        this.updateVertices();
    }

    display() {
        stroke(150, 150, 150);
        strokeWeight(config.borderThickness);
        noFill();
        beginShape();
        for (let v of this.vertices) {
            vertex(v.x, v.y);
        }
        endShape(CLOSE);
    }

    getEdges() {
        let edges = [];
        for (let i = 0; i < this.vertices.length; i++) {
            let v1 = this.vertices[i];
            let v2 = this.vertices[(i + 1) % this.vertices.length];
            edges.push({ v1, v2 });
        }
        return edges;
    }

    checkCollisionWithSphere(sphere) {
        let edges = this.getEdges();
        
        for (let edge of edges) {
            let edgeVec = p5.Vector.sub(edge.v2, edge.v1);
            let sphereToEdgeStart = p5.Vector.sub(sphere.pos, edge.v1);
            
            let edgeLength = edgeVec.mag();
            edgeVec.normalize();
            
            let projection = sphereToEdgeStart.dot(edgeVec);
            projection = constrain(projection, 0, edgeLength);
            
            let closestPoint = p5.Vector.add(edge.v1, p5.Vector.mult(edgeVec, projection));
            let distance = p5.Vector.dist(sphere.pos, closestPoint);
            
            if (distance < sphere.radius) {
                let normal = p5.Vector.sub(sphere.pos, closestPoint);
                normal.normalize();
                
                let overlap = sphere.radius - distance;
                sphere.pos.add(p5.Vector.mult(normal, overlap));
                
                let velAlongNormal = sphere.vel.dot(normal);
                
                if (velAlongNormal < 0) {
                    let restitution = config.wallBounciness;
                    let impulse = normal.copy().mult(-(1 + restitution) * velAlongNormal);
                    sphere.vel.add(impulse);
                    
                    let tangent = createVector(-normal.y, normal.x);
                    let velAlongTangent = sphere.vel.dot(tangent);
                    let frictionImpulse = tangent.copy().mult(-velAlongTangent * config.friction);
                    sphere.vel.add(frictionImpulse);
                    
                    let rotationalVel = p5.Vector.sub(sphere.pos, this.pos);
                    rotationalVel.rotate(HALF_PI);
                    rotationalVel.setMag(config.rotationSpeed * this.radius / 60);
                    sphere.vel.add(rotationalVel.mult(0.5));
                }
            }
        }
    }

    containsPoint(x, y) {
        let point = createVector(x, y);
        let center = this.pos;
        let distance = p5.Vector.dist(point, center);
        return distance < this.radius * 0.9;
    }
}

function setup() {
    let canvasContainer = document.getElementById('canvas-container');
    let canvasWidth = canvasContainer.offsetWidth;
    let canvasHeight = window.innerHeight - 140;
    
    let canvas = createCanvas(canvasWidth, canvasHeight);
    canvas.parent('canvas-container');
    
    let hexRadius = min(width, height) * 0.35;
    hexagon = new Hexagon(width / 2, height / 2, hexRadius);
    
    initializeSpheres();
    setupControls();
}

function draw() {
    let bgColor = color(config.bgColor);
    background(bgColor);
    
    if (!isPaused) {
        hexagon.rotate(config.rotationSpeed);
        
        for (let sphere of spheres) {
            let gravity = createVector(0, config.gravity * sphere.mass * 0.1);
            sphere.applyForce(gravity);
            
            sphere.update();
            hexagon.checkCollisionWithSphere(sphere);
        }
        
        for (let i = 0; i < spheres.length; i++) {
            for (let j = i + 1; j < spheres.length; j++) {
                if (spheres[i].checkCollisionWithSphere(spheres[j])) {
                    spheres[i].resolveCollisionWithSphere(spheres[j]);
                }
            }
        }
    }
    
    hexagon.display();
    
    for (let sphere of spheres) {
        sphere.display();
    }
    
    updateFPS();
}

function initializeSpheres() {
    spheres = [];
    let hexRadius = hexagon.radius * 0.8;
    
    for (let i = 0; i < config.numSpheres; i++) {
        let angle = random(TWO_PI);
        let distance = random(hexRadius * 0.3);
        let x = hexagon.pos.x + cos(angle) * distance;
        let y = hexagon.pos.y + sin(angle) * distance;
        
        let mass = config.variableMass ? random(0.5, 2) : 1;
        let sphere = new Sphere(x, y, config.sphereSize, mass);
        spheres.push(sphere);
    }
}

function updateFPS() {
    let currentTime = millis();
    let deltaTime = currentTime - lastFrameTime;
    lastFrameTime = currentTime;
    
    if (deltaTime > 0) {
        let fps = 1000 / deltaTime;
        fpsHistory.push(fps);
        if (fpsHistory.length > 10) {
            fpsHistory.shift();
        }
        
        let avgFps = fpsHistory.reduce((a, b) => a + b, 0) / fpsHistory.length;
        document.getElementById('fps').textContent = Math.round(avgFps);
    }
}

function setupControls() {
    document.getElementById('startPauseBtn').addEventListener('click', () => {
        isPaused = !isPaused;
        document.getElementById('startPauseBtn').textContent = isPaused ? 'Start' : 'Pause';
    });
    
    document.getElementById('resetBtn').addEventListener('click', () => {
        initializeSpheres();
    });
    
    setupSlider('numSpheres', (value) => {
        config.numSpheres = parseInt(value);
        initializeSpheres();
    });
    
    setupSlider('sphereSize', (value) => {
        config.sphereSize = parseFloat(value);
        for (let sphere of spheres) {
            sphere.radius = config.sphereSize;
        }
    });
    
    document.getElementById('variableMass').addEventListener('change', (e) => {
        config.variableMass = e.target.checked;
        initializeSpheres();
    });
    
    setupSlider('wallBounciness', (value) => {
        config.wallBounciness = parseFloat(value);
    });
    
    setupSlider('sphereBounciness', (value) => {
        config.sphereBounciness = parseFloat(value);
    });
    
    setupSlider('gravity', (value) => {
        config.gravity = parseFloat(value);
    });
    
    setupSlider('friction', (value) => {
        config.friction = parseFloat(value);
    });
    
    setupSlider('airResistance', (value) => {
        config.airResistance = parseFloat(value);
    });
    
    setupSlider('rotationSpeed', (value) => {
        config.rotationSpeed = parseFloat(value);
    });
    
    setupSlider('velocityMultiplier', (value) => {
        config.velocityMultiplier = parseFloat(value);
    });
    
    document.getElementById('enableTrails').addEventListener('change', (e) => {
        config.enableTrails = e.target.checked;
    });
    
    setupSlider('borderThickness', (value) => {
        config.borderThickness = parseInt(value);
    });
    
    document.getElementById('bgColor').addEventListener('input', (e) => {
        config.bgColor = e.target.value;
    });
}

function setupSlider(id, callback) {
    let slider = document.getElementById(id);
    let valueDisplay = document.getElementById(id + 'Value');
    
    slider.addEventListener('input', (e) => {
        let value = e.target.value;
        valueDisplay.textContent = value;
        callback(value);
    });
}

function windowResized() {
    let canvasContainer = document.getElementById('canvas-container');
    let canvasWidth = canvasContainer.offsetWidth;
    let canvasHeight = window.innerHeight - 140;
    
    resizeCanvas(canvasWidth, canvasHeight);
    
    let hexRadius = min(width, height) * 0.35;
    hexagon.pos.set(width / 2, height / 2);
    hexagon.radius = hexRadius;
    hexagon.updateVertices();
    
    for (let sphere of spheres) {
        let dx = sphere.pos.x - width / 2;
        let dy = sphere.pos.y - height / 2;
        let distance = sqrt(dx * dx + dy * dy);
        
        if (distance > hexRadius * 0.8) {
            let angle = atan2(dy, dx);
            sphere.pos.x = width / 2 + cos(angle) * hexRadius * 0.5;
            sphere.pos.y = height / 2 + sin(angle) * hexRadius * 0.5;
        }
    }
}
