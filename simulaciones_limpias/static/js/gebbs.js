// Inicializar tooltips
var tooltipTriggerList = [].slice.call(document.querySelectorAll('[data-bs-toggle="tooltip"]'))
var tooltipList = tooltipTriggerList.map(function (tooltipTriggerEl) {
    return new bootstrap.Tooltip(tooltipTriggerEl)
});

const btnGenerarGibbs = document.getElementById('btnGenerarGibbs');
const loadingIndicator = document.getElementById('loadingIndicator');

// Variables para Three.js
let scene, camera, renderer, controls;
let histogramBars = [];
let samplePoints = [];
let theoreticalSurface = null;

// Variables para almacenar datos de la última simulación
let lastSimulationData = null;
let lastHistogramData = null;
let lastGridSize = 15;

// Función corregida para inicializar Three.js con mejor vista inicial
function initThreeJS() {
    scene = new THREE.Scene();
    scene.background = new THREE.Color(0xf8f9fa);
    
    const container = document.getElementById('threejs-container');
    camera = new THREE.PerspectiveCamera(75, container.clientWidth / container.clientHeight, 0.1, 1000);
    
    // Mejor posición inicial de cámara - más centrada y con mejor ángulo
    camera.position.set(3.5, 2.5, 3.5);
    camera.lookAt(1, 0.5, 1);
    
    renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setClearColor(0xf8f9fa, 1);
    container.appendChild(renderer.domElement);
    
    controls = new THREE.OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.minDistance = 2;
    controls.maxDistance = 12;
    controls.target.set(1, 0.3, 1); // Centrado en los datos con altura media
    controls.enablePan = true;
    controls.enableZoom = true;
    controls.enableRotate = true;
    
    // Iluminación mejorada
    const ambientLight = new THREE.AmbientLight(0x404040, 0.4);
    scene.add(ambientLight);
    
    // Luz principal
    const directionalLight = new THREE.DirectionalLight(0xffffff, 0.8);
    directionalLight.position.set(4, 4, 4);
    directionalLight.castShadow = true;
    directionalLight.shadow.mapSize.width = 2048;
    directionalLight.shadow.mapSize.height = 2048;
    directionalLight.shadow.camera.near = 0.5;
    directionalLight.shadow.camera.far = 15;
    scene.add(directionalLight);
    
    // Luz de relleno
    const fillLight = new THREE.DirectionalLight(0x87ceeb, 0.3);
    fillLight.position.set(-2, 3, -2);
    scene.add(fillLight);
    
    // Plano base mejorado
    const planeGeometry = new THREE.PlaneGeometry(2.1, 2.1);
    const planeMaterial = new THREE.MeshLambertMaterial({ 
        color: 0xe8e8e8, 
        transparent: true, 
        opacity: 0.4 
    });
    const plane = new THREE.Mesh(planeGeometry, planeMaterial);
    plane.rotation.x = -Math.PI / 2;
    plane.position.set(1, -0.01, 1);
    plane.receiveShadow = true;
    scene.add(plane);
    
    // Marco del área de datos
    addDataFrame();
    
    // Ejes de coordenadas
    const axesHelper = new THREE.AxesHelper(2.2);
    scene.add(axesHelper);
    
    addAxisLabels();
    
    window.addEventListener('resize', onWindowResize);
    animate();
}

// Nueva función para agregar marco del área de datos
function addDataFrame() {
    const frameGeometry = new THREE.EdgesGeometry(new THREE.BoxGeometry(2, 0.01, 2));
    const frameMaterial = new THREE.LineBasicMaterial({ color: 0x666666, linewidth: 2 });
    const frame = new THREE.LineSegments(frameGeometry, frameMaterial);
    frame.position.set(1, 0, 1);
    scene.add(frame);
}

function addAxisLabels() {
    for (let i = 0; i <= 2; i += 0.5) {
        const geometry = new THREE.SphereGeometry(0.02, 8, 8);
        const material = new THREE.MeshBasicMaterial({ color: 0x333333 });
        const marker = new THREE.Mesh(geometry, material);
        marker.position.set(i, 0, 0);
        scene.add(marker);
    }
    
    for (let i = 0; i <= 2; i += 0.5) {
        const geometry = new THREE.SphereGeometry(0.02, 8, 8);
        const material = new THREE.MeshBasicMaterial({ color: 0x333333 });
        const marker = new THREE.Mesh(geometry, material);
        marker.position.set(0, 0, i);
        scene.add(marker);
    }
}

function onWindowResize() {
    const container = document.getElementById('threejs-container');
    camera.aspect = container.clientWidth / container.clientHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(container.clientWidth, container.clientHeight);
}

function animate() {
    requestAnimationFrame(animate);
    controls.update();
    renderer.render(scene, camera);
}

function calcularEstadisticas(xs, ys) {
    if (xs.length === 0 || ys.length === 0) return {};
    
    const mediaX = xs.reduce((a, b) => a + b, 0) / xs.length;
    const mediaY = ys.reduce((a, b) => a + b, 0) / ys.length;
    
    const varianzaX = xs.reduce((a, b) => a + Math.pow(b - mediaX, 2), 0) / xs.length;
    const varianzaY = ys.reduce((a, b) => a + Math.pow(b - mediaY, 2), 0) / ys.length;
    
    let covarianza = 0;
    for (let i = 0; i < xs.length; i++) {
        covarianza += (xs[i] - mediaX) * (ys[i] - mediaY);
    }
    covarianza /= xs.length;
    
    const correlacion = covarianza / (Math.sqrt(varianzaX) * Math.sqrt(varianzaY));
    
    return { mediaX, mediaY, varianzaX, varianzaY, correlacion };
}

function create2DHistogram(xs, ys, gridSize) {
    const xMin = 0, xMax = 2;
    const yMin = 0, yMax = 2;
    
    const xStep = (xMax - xMin) / gridSize;
    const yStep = (yMax - yMin) / gridSize;
    
    const counts = Array(gridSize).fill().map(() => Array(gridSize).fill(0));
    
    for (let i = 0; i < xs.length; i++) {
        const x = xs[i];
        const y = ys[i];
        
        if (x >= xMin && x <= xMax && y >= yMin && y <= yMax) {
            const xIndex = Math.min(Math.floor((x - xMin) / xStep), gridSize - 1);
            const yIndex = Math.min(Math.floor((y - yMin) / yStep), gridSize - 1);
            
            counts[yIndex][xIndex]++;
        }
    }
    
    const totalSamples = xs.length;
    const cellArea = xStep * yStep;
    const density = counts.map(row => 
        row.map(count => count / (totalSamples * cellArea))
    );
    
    return { counts, density, xStep, yStep };
}

// Función mejorada para crear el histograma 3D con mejor diseño
function create3DHistogram(density, gridSize, xStep, yStep) {
    histogramBars.forEach(bar => scene.remove(bar));
    histogramBars = [];
    
    const maxDensity = Math.max(...density.flat());
    if (maxDensity === 0) return;
    
    // Paleta de colores mejorada
    const colorScale = [
        new THREE.Color(0x3498db), // Azul claro
        new THREE.Color(0x2980b9), // Azul medio
        new THREE.Color(0x8e44ad), // Púrpura medio
        new THREE.Color(0x691b60), // Púrpura oscuro
        new THREE.Color(0x4a0e4e)  // Púrpura muy oscuro
    ];
    
    for (let i = 0; i < gridSize; i++) {
        for (let j = 0; j < gridSize; j++) {
            const cellDensity = density[i][j];
            
            if (cellDensity === 0) continue;
            
            const height = (cellDensity / maxDensity) * 1.8;
            
            const x = j * xStep + xStep / 2;
            const z = i * yStep + yStep / 2;
            const y = height / 2;
            
            // Selección de color basada en densidad
            const colorRatio = cellDensity / maxDensity;
            const colorIndex = Math.floor(colorRatio * (colorScale.length - 1));
            const nextColorIndex = Math.min(colorIndex + 1, colorScale.length - 1);
            const localRatio = (colorRatio * (colorScale.length - 1)) - colorIndex;
            
            const color = new THREE.Color().lerpColors(colorScale[colorIndex], colorScale[nextColorIndex], localRatio);
            
            // Geometría con bordes redondeados simulados
            const geometry = new THREE.BoxGeometry(xStep * 0.95, height, yStep * 0.95);
            
            // Material mejorado con efectos
            const material = new THREE.MeshPhongMaterial({ 
                color: color,
                transparent: true,
                opacity: 0.9,
                shininess: 30,
                specular: new THREE.Color(0x222222)
            });
            
            const bar = new THREE.Mesh(geometry, material);
            bar.position.set(x, y, z);
            bar.castShadow = true;
            bar.receiveShadow = true;
            
            // Efecto de borde sutil
            const edgeGeometry = new THREE.EdgesGeometry(geometry);
            const edgeMaterial = new THREE.LineBasicMaterial({ 
                color: 0x333333, 
                transparent: true, 
                opacity: 0.2 
            });
            const edges = new THREE.LineSegments(edgeGeometry, edgeMaterial);
            edges.position.copy(bar.position);
            
            scene.add(bar);
            scene.add(edges);
            histogramBars.push(bar);
            histogramBars.push(edges);
        }
    }
}

// Función mejorada para crear puntos de muestra
function createSamplePoints(xs, ys) {
    samplePoints.forEach(point => scene.remove(point));
    samplePoints = [];
    
    const geometry = new THREE.BufferGeometry();
    const positions = [];
    const colors = [];
    
    const sampleSize = Math.min(1500, xs.length);
    const step = Math.max(1, Math.floor(xs.length / sampleSize));
    
    // Crear gradiente de colores para los puntos
    const pointColor1 = new THREE.Color(0xff4444);
    const pointColor2 = new THREE.Color(0xff8888);
    
    for (let i = 0; i < xs.length; i += step) {
        positions.push(xs[i], 0.08, ys[i]);
        
        // Color aleatorio entre dos tonos
        const t = Math.random();
        const color = new THREE.Color().lerpColors(pointColor1, pointColor2, t);
        colors.push(color.r, color.g, color.b);
    }
    
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    
    const material = new THREE.PointsMaterial({
        size: 5,
        sizeAttenuation: false,
        vertexColors: true,
        transparent: true,
        opacity: 0.8
    });
    
    const points = new THREE.Points(geometry, material);
    scene.add(points);
    samplePoints.push(points);
}

// Función mejorada para superficie teórica
function createTheoreticalSurface(gridSize) {
    if (theoreticalSurface) {
        scene.remove(theoreticalSurface);
    }
    
    const xMin = 0, xMax = 2;
    const yMin = 0, yMax = 2;
    
    const xStep = (xMax - xMin) / gridSize;
    const yStep = (yMax - yMin) / gridSize;
    
    const geometry = new THREE.BufferGeometry();
    const vertices = [];
    const indices = [];
    
    for (let i = 0; i <= gridSize; i++) {
        for (let j = 0; j <= gridSize; j++) {
            const x = j * xStep;
            const yVal = i * yStep;
            const height = (1/28) * (2*x + 3*yVal + 2);
            
            vertices.push(x, height, yVal);
        }
    }
    
    for (let i = 0; i < gridSize; i++) {
        for (let j = 0; j < gridSize; j++) {
            const a = i * (gridSize + 1) + j;
            const b = a + 1;
            const c = a + (gridSize + 1);
            const d = c + 1;
            
            indices.push(a, b, c);
            indices.push(b, d, c);
        }
    }
    
    geometry.setIndex(indices);
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
    geometry.computeVertexNormals();
    
    const material = new THREE.MeshPhongMaterial({
        color: 0x00cc44,
        wireframe: true,
        transparent: true,
        opacity: 0.6,
        linewidth: 2
    });
    
    theoreticalSurface = new THREE.Mesh(geometry, material);
    scene.add(theoreticalSurface);
}

// NUEVA FUNCIÓN: Solo actualiza la visualización sin generar nuevos datos
function updateVisualization() {
    if (!lastSimulationData || !lastHistogramData) return;
    
    // Limpiar visualización anterior
    histogramBars.forEach(bar => scene.remove(bar));
    samplePoints.forEach(point => scene.remove(point));
    if (theoreticalSurface) scene.remove(theoreticalSurface);
    
    histogramBars = [];
    samplePoints = [];
    theoreticalSurface = null;
    
    // Mostrar elementos según switches
    if (document.getElementById('showHistogram').checked) {
        create3DHistogram(lastHistogramData.density, lastGridSize, lastHistogramData.xStep, lastHistogramData.yStep);
    }
    
    if (document.getElementById('showPoints').checked) {
        createSamplePoints(lastSimulationData.xs, lastSimulationData.ys);
    }
    
    if (document.getElementById('showTheoretical').checked) {
        createTheoreticalSurface(lastGridSize);
    }
}

// Event listener principal (solo para generar nueva simulación)
btnGenerarGibbs.addEventListener('click', async () => {
    const n = parseInt(document.getElementById('numMuestras').value);
    const burnIn = parseInt(document.getElementById('burnIn').value);
    const x0 = parseFloat(document.getElementById('x0').value);
    const y0 = parseFloat(document.getElementById('y0').value);
    const gridSize = parseInt(document.getElementById('gridSize').value);
    
    if (isNaN(n) || n <= 0) {
        alert("Por favor, ingrese un número válido de muestras (n > 0)");
        return;
    }
    
    if (isNaN(burnIn) || burnIn < 0) {
        alert("Por favor, ingrese un valor válido para burn-in (≥ 0)");
        return;
    }
    
    if (isNaN(x0) || x0 < 0 || x0 > 2) {
        alert("Por favor, ingrese un valor válido para X (0 ≤ X ≤ 2)");
        return;
    }
    
    if (isNaN(y0) || y0 < 0 || y0 > 2) {
        alert("Por favor, ingrese un valor válido para Y (0 ≤ Y ≤ 2)");
        return;
    }

    loadingIndicator.style.display = 'flex';
    btnGenerarGibbs.disabled = true;

    try {
        const response = await fetch('/gebbs', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ n, burn_in: burnIn, x0, y0 })
        });

        if (!response.ok) {
            throw new Error('Error en la solicitud: ' + response.statusText);
        }

        const data = await response.json();
        
        // Guardar datos de la simulación
        lastSimulationData = data;
        lastGridSize = gridSize;
        
        const stats = calcularEstadisticas(data.xs, data.ys);
        
        document.getElementById('mediaX').textContent = stats.mediaX.toFixed(4);
        document.getElementById('mediaY').textContent = stats.mediaY.toFixed(4);
        document.getElementById('varianzaX').textContent = stats.varianzaX.toFixed(4);
        document.getElementById('varianzaY').textContent = stats.varianzaY.toFixed(4);
        document.getElementById('correlacion').textContent = stats.correlacion.toFixed(4);
        
        // Calcular histograma y guardarlo
        lastHistogramData = create2DHistogram(data.xs, data.ys, gridSize);
        
        // Actualizar visualización
        updateVisualization();
        
    } catch (error) {
        console.error('Error:', error);
        alert('Error al generar la simulación: ' + error.message);
    } finally {
        loadingIndicator.style.display = 'none';
        btnGenerarGibbs.disabled = false;
    }
});

// CORREGIDO: Event listeners para controles de visualización (solo actualizan vista)
document.getElementById('showHistogram').addEventListener('change', updateVisualization);
document.getElementById('showPoints').addEventListener('change', updateVisualization);
document.getElementById('showTheoretical').addEventListener('change', updateVisualization);

// Inicializar al cargar la página
window.addEventListener('load', () => {
    initThreeJS();
    setTimeout(() => btnGenerarGibbs.click(), 100);
});