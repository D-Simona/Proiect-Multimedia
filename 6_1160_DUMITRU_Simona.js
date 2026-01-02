document.addEventListener('DOMContentLoaded', function() {

let currentTool = null;
let isDrawing = false;
let isDragging = false;
let isDrawingCurve = false;
let dragOffsetX = 0;
let dragOffsetY = 0;
let dragStartX = 0;
let dragStartY = 0;
let startX = 0;
let startY = 0;
let tempElement = null;
let lineColor = '#000000';
let lineThickness = 2;
let selectedElement = null;
let selectedControlPoint = null;
let curvePoints = [];
let history = [];
const MAX_HISTORY = 5;

const canvas = document.getElementById('canvas');
const selectBtn = document.getElementById('selectBtn');
const lineBtn = document.getElementById('lineBtn');
const rectBtn = document.getElementById('rectBtn');
const ellipseBtn = document.getElementById('ellipseBtn');
const curveBtn = document.getElementById('curveBtn');
const deleteBtn = document.getElementById('deleteBtn');
const undoBtn = document.getElementById('undoBtn');
const clearBtn = document.getElementById('clearBtn');
const savePngBtn = document.getElementById('savePngBtn');
const saveJpegBtn = document.getElementById('saveJpegBtn');
const colorPicker = document.getElementById('colorPicker');
const thicknessPicker = document.getElementById('thicknessPicker');
const thicknessValue = document.getElementById('thicknessValue');

if (!canvas) {
    console.error('Canvas element not found!');
    return;
}

// Event listeners pentru butoane
selectBtn.addEventListener('click', () => selectTool('selectare'));
lineBtn.addEventListener('click', () => selectTool('linie'));
rectBtn.addEventListener('click', () => selectTool('dreptunghi'));
ellipseBtn.addEventListener('click', () => selectTool('elipsa'));
curveBtn.addEventListener('click', () => selectTool('curba'));
deleteBtn.addEventListener('click', deleteSelected);
undoBtn.addEventListener('click', undo);
clearBtn.addEventListener('click', clearCanvas);
savePngBtn.addEventListener('click', () => saveAsImage('png'));
saveJpegBtn.addEventListener('click', () => saveAsImage('jpeg'));

// Utilizare tastatura
document.addEventListener('keydown', (e) => {
    // Undo (tastele Ctrl+Z)
    if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
        e.preventDefault();
        undo();
    }
    
    // Stergere elemente selectate (tasta DEL)
    if (e.key === 'Delete') {
        e.preventDefault();
        deleteSelected();
    }
    
    // Oprire desenare curba (Dublu click sau enter)
    if (e.key === 'Enter' && currentTool === 'curba' && isDrawingCurve && curvePoints.length >= 2) {
        e.preventDefault();
        finalizeCurve();
    }
    
    // Anulare desenare curba (tasta Esc)
    if (e.key === 'Escape' && currentTool === 'curba' && isDrawingCurve) {
        e.preventDefault();
        // Clear temp elements
        const tempPoints = canvas.querySelectorAll('[data-curve-temp="true"]');
        tempPoints.forEach(p => p.remove());
        const tempPath = canvas.querySelector('[data-curve-preview="true"]');
        if (tempPath) tempPath.remove();
        isDrawingCurve = false;
        curvePoints = [];
        console.log('Desenare curba anulata');
    }
});

// Event listeners pentru culoare si grosime
colorPicker.addEventListener('input', (e) => {
    lineColor = e.target.value;
    if (selectedElement && currentTool === 'selectare') {
        saveState();
        selectedElement.setAttribute('stroke', lineColor);
    }
    console.log('Culoare selectată:', lineColor);
});

thicknessPicker.addEventListener('input', (e) => {
    lineThickness = parseInt(e.target.value);
    thicknessValue.textContent = lineThickness;
    if (selectedElement && currentTool === 'selectare') {
        saveState();
        selectedElement.setAttribute('stroke-width', String(lineThickness));
    }
    console.log('Grosime selectată:', lineThickness);
});

// Event listeners pentru canvas
canvas.addEventListener('mousedown', startDrawing);
canvas.addEventListener('mousemove', draw);
canvas.addEventListener('mouseup', stopDrawing);
canvas.addEventListener('mouseleave', stopDrawing);

function selectTool(tool) {
    currentTool = tool;
    deselectElement();
    curvePoints = [];
    isDrawingCurve = false;
    
    document.querySelectorAll('.tool-btn').forEach(btn => {
        btn.classList.remove('active');
    });
    
    switch(tool) {
        case 'selectare':
            selectBtn.classList.add('active');
            deleteBtn.disabled = false;
            break;
        case 'linie':
            lineBtn.classList.add('active');
            deleteBtn.disabled = true;
            break;
        case 'dreptunghi':
            rectBtn.classList.add('active');
            deleteBtn.disabled = true;
            break;
        case 'elipsa':
            ellipseBtn.classList.add('active');
            deleteBtn.disabled = true;
            break;
        case 'curba':
            curveBtn.classList.add('active');
            deleteBtn.disabled = true;
            break;
    }
}

function getMousePos(e) {
    const rect = canvas.getBoundingClientRect();
    const viewBox = canvas.viewBox.baseVal;
    
    const scaleX = viewBox.width / rect.width;
    const scaleY = viewBox.height / rect.height;
    
    const x = (e.clientX - rect.left) * scaleX + viewBox.x;
    const y = (e.clientY - rect.top) * scaleY + viewBox.y;
    
    return { x, y };
}

function startDrawing(e) {
    if (!currentTool) return;
    
    const pos = getMousePos(e);
    
    if (currentTool === 'selectare') {
        const element = e.target;
        
        if (element.classList && element.classList.contains('curve-point')) {
            selectedControlPoint = element;
            selectedControlPoint.classList.add('dragging');
            isDragging = true;
            dragStartX = pos.x;
            dragStartY = pos.y;
            saveState();
            return;
        }
        
        if (element !== canvas && (element.tagName === 'line' || element.tagName === 'rect' || element.tagName === 'ellipse' || element.tagName === 'path')) {
            selectElement(element);
            
            isDragging = true;
            dragStartX = pos.x;
            dragStartY = pos.y;
            
            saveState();
            
            if (element.tagName === 'line') {
                dragOffsetX = parseFloat(element.getAttribute('x1'));
                dragOffsetY = parseFloat(element.getAttribute('y1'));
            } else if (element.tagName === 'rect') {
                dragOffsetX = parseFloat(element.getAttribute('x'));
                dragOffsetY = parseFloat(element.getAttribute('y'));
            } else if (element.tagName === 'ellipse') {
                dragOffsetX = parseFloat(element.getAttribute('cx'));
                dragOffsetY = parseFloat(element.getAttribute('cy'));
            }
        } else {
            deselectElement();
        }
        return;
    }
    
    if (currentTool === 'curba') {
        if (curvePoints.length > 1 && 
            Math.abs(pos.x - curvePoints[curvePoints.length - 1].x) < 10 &&
            Math.abs(pos.y - curvePoints[curvePoints.length - 1].y) < 10) {
            curvePoints.pop(); 
            finalizeCurve();
            return;
        }
        
        if (!isDrawingCurve) {
            saveState();
            isDrawingCurve = true;
            curvePoints = [];
        }
        
        curvePoints.push({x: pos.x, y: pos.y});
        updateCurvePreview();
        
        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('cx', pos.x);
        circle.setAttribute('cy', pos.y);
        circle.setAttribute('r', '3');
        circle.setAttribute('fill', '#3498db');
        circle.setAttribute('data-curve-temp', 'true');
        canvas.appendChild(circle);
        
        console.log('Punct adaugat. Total puncte:', curvePoints.length);
        return;
    }
    
    saveState();
    isDrawing = true;
    startX = pos.x;
    startY = pos.y;
}

function draw(e) {
    if (!isDrawing && !isDragging) return;
    
    const pos = getMousePos(e);
    
    if (isDragging && selectedControlPoint && selectedControlPoint.circle) {
        const deltaX = pos.x - dragStartX;
        const deltaY = pos.y - dragStartY;
        
        const cx = parseFloat(selectedControlPoint.circle.getAttribute('cx'));
        const cy = parseFloat(selectedControlPoint.circle.getAttribute('cy'));
        
        selectedControlPoint.circle.setAttribute('cx', cx + deltaX);
        selectedControlPoint.circle.setAttribute('cy', cy + deltaY);
        
        updateCurveFromPoints();
        
        dragStartX = pos.x;
        dragStartY = pos.y;
        return;
    }
    
    if (isDragging && selectedElement) {
        const deltaX = pos.x - dragStartX;
        const deltaY = pos.y - dragStartY;
        
        const element = selectedElement;
        
        if (element.tagName === 'line') {
            element.setAttribute('x1', dragOffsetX + deltaX);
            element.setAttribute('y1', dragOffsetY + deltaY);
            const x2Offset = parseFloat(element.getAttribute('x2')) - parseFloat(element.getAttribute('x1'));
            const y2Offset = parseFloat(element.getAttribute('y2')) - parseFloat(element.getAttribute('y1'));
            element.setAttribute('x2', dragOffsetX + deltaX + x2Offset);
            element.setAttribute('y2', dragOffsetY + deltaY + y2Offset);
        } else if (element.tagName === 'rect') {
            element.setAttribute('x', dragOffsetX + deltaX);
            element.setAttribute('y', dragOffsetY + deltaY);
        } else if (element.tagName === 'ellipse') {
            element.setAttribute('cx', dragOffsetX + deltaX);
            element.setAttribute('cy', dragOffsetY + deltaY);
        }
        return;
    }
    
    if (!isDrawing || !currentTool) return;
    
    if (tempElement) {
        tempElement.remove();
    }
    
    switch(currentTool) {
        case 'linie':
            tempElement = drawLinePreview(startX, startY, pos.x, pos.y);
            break;
        case 'dreptunghi':
            tempElement = drawRectanglePreview(startX, startY, pos.x, pos.y);
            break;
        case 'elipsa':
            tempElement = drawEllipsePreview(startX, startY, pos.x, pos.y);
            break;
    }
}

function stopDrawing() {
    if (isDragging) {
        isDragging = false;
        return;
    }
    
    if (!isDrawing) return;
    
    isDrawing = false;
    
    if (tempElement) {
        tempElement.remove();
        
        switch(currentTool) {
            case 'linie':
                const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
                line.setAttribute('x1', startX);
                line.setAttribute('y1', startY);
                line.setAttribute('x2', tempElement.getAttribute('x2'));
                line.setAttribute('y2', tempElement.getAttribute('y2'));
                line.setAttribute('stroke', lineColor);
                line.setAttribute('stroke-width', String(lineThickness));
                canvas.appendChild(line);
                break;
            case 'dreptunghi':
                const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
                rect.setAttribute('x', tempElement.getAttribute('x'));
                rect.setAttribute('y', tempElement.getAttribute('y'));
                rect.setAttribute('width', tempElement.getAttribute('width'));
                rect.setAttribute('height', tempElement.getAttribute('height'));
                rect.setAttribute('fill', 'none');
                rect.setAttribute('stroke', lineColor);
                rect.setAttribute('stroke-width', String(lineThickness));
                canvas.appendChild(rect);
                break;
            case 'elipsa':
                const ellipse = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
                ellipse.setAttribute('cx', tempElement.getAttribute('cx'));
                ellipse.setAttribute('cy', tempElement.getAttribute('cy'));
                ellipse.setAttribute('rx', tempElement.getAttribute('rx'));
                ellipse.setAttribute('ry', tempElement.getAttribute('ry'));
                ellipse.setAttribute('fill', 'none');
                ellipse.setAttribute('stroke', lineColor);
                ellipse.setAttribute('stroke-width', String(lineThickness));
                canvas.appendChild(ellipse);
                break;
        }
    }
    
    tempElement = null;
}

function updateCurvePreview() {
    const oldPath = canvas.querySelector('[data-curve-preview="true"]');
    if (oldPath) oldPath.remove();
    
    if (curvePoints.length < 2) return;
    
    let pathData = 'M ' + curvePoints[0].x + ' ' + curvePoints[0].y;
    
    for (let i = 1; i < curvePoints.length; i++) {
        const cp = curvePoints[i-1];
        const np = curvePoints[i];
        const midX = (cp.x + np.x) / 2;
        const midY = (cp.y + np.y) / 2;
        
        pathData += ' Q ' + cp.x + ' ' + cp.y + ' ' + midX + ' ' + midY;
    }
    
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', pathData);
    path.setAttribute('stroke', '#3498db');
    path.setAttribute('stroke-width', String(lineThickness));
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke-dasharray', '5,5');
    path.setAttribute('opacity', '0.7');
    path.setAttribute('data-curve-preview', 'true');
    
    canvas.appendChild(path);
}

function updateCurveFromPoints() {
    if (!selectedControlPoint || !selectedControlPoint.pathElement) return;
    
    const pathElement = selectedControlPoint.pathElement;
    if (pathElement.tagName !== 'path') return;
    
    const points = [];
    const controlPoints = document.querySelectorAll('.curve-point');
    
    controlPoints.forEach((cp, idx) => {
        const cx = parseFloat(cp.getAttribute('cx'));
        const cy = parseFloat(cp.getAttribute('cy'));
        points.push({x: cx, y: cy});
    });
    
    if (points.length < 2) return;
    
    let pathData = 'M ' + points[0].x + ' ' + points[0].y;
    
    for (let i = 1; i < points.length; i++) {
        const cp = points[i-1];
        const np = points[i];
        const midX = (cp.x + np.x) / 2;
        const midY = (cp.y + np.y) / 2;
        
        pathData += ' Q ' + cp.x + ' ' + cp.y + ' ' + midX + ' ' + midY;
    }
    
    pathElement.setAttribute('d', pathData);
}

function finalizeCurve() {
    if (curvePoints.length < 2) {
        console.log('Necesita cel putin 2 puncte pentru curba');
        const tempPoints = canvas.querySelectorAll('[data-curve-temp="true"]');
        tempPoints.forEach(p => p.remove());
        const tempPath = canvas.querySelector('[data-curve-preview="true"]');
        if (tempPath) tempPath.remove();
        return;
    }
    
    const tempPoints = canvas.querySelectorAll('[data-curve-temp="true"]');
    tempPoints.forEach(p => p.remove());
    const tempPath = canvas.querySelector('[data-curve-preview="true"]');
    if (tempPath) tempPath.remove();
    
    let pathData = 'M ' + curvePoints[0].x + ' ' + curvePoints[0].y;
    
    for (let i = 1; i < curvePoints.length; i++) {
        const cp = curvePoints[i-1];
        const np = curvePoints[i];
        const midX = (cp.x + np.x) / 2;
        const midY = (cp.y + np.y) / 2;
        
        pathData += ' Q ' + cp.x + ' ' + cp.y + ' ' + midX + ' ' + midY;
    }
    
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', pathData);
    path.setAttribute('stroke', lineColor);
    path.setAttribute('stroke-width', String(lineThickness));
    path.setAttribute('fill', 'none');
    
    canvas.appendChild(path);
    
    isDrawingCurve = false;
    curvePoints = [];
    
    console.log('Curba finalizata');
}

function drawLinePreview(x1, y1, x2, y2) {
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', x1);
    line.setAttribute('y1', y1);
    line.setAttribute('x2', x2);
    line.setAttribute('y2', y2);
    line.setAttribute('stroke', '#3498db');
    line.setAttribute('stroke-width', String(lineThickness));
    line.setAttribute('stroke-dasharray', '5,5');
    line.setAttribute('opacity', '0.7');
    
    canvas.appendChild(line);
    return line;
}

function drawRectanglePreview(x1, y1, x2, y2) {
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    
    const x = Math.min(x1, x2);
    const y = Math.min(y1, y2);
    const width = Math.abs(x2 - x1);
    const height = Math.abs(y2 - y1);
    
    rect.setAttribute('x', x);
    rect.setAttribute('y', y);
    rect.setAttribute('width', width);
    rect.setAttribute('height', height);
    rect.setAttribute('fill', 'none');
    rect.setAttribute('stroke', '#3498db');
    rect.setAttribute('stroke-width', String(lineThickness));
    rect.setAttribute('stroke-dasharray', '5,5');
    rect.setAttribute('opacity', '0.7');
    
    canvas.appendChild(rect);
    return rect;
}

function drawEllipsePreview(x1, y1, x2, y2) {
    const ellipse = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
    
    const cx = (x1 + x2) / 2;
    const cy = (y1 + y2) / 2;
    const rx = Math.abs(x2 - x1) / 2;
    const ry = Math.abs(y2 - y1) / 2;
    
    ellipse.setAttribute('cx', cx);
    ellipse.setAttribute('cy', cy);
    ellipse.setAttribute('rx', rx);
    ellipse.setAttribute('ry', ry);
    ellipse.setAttribute('fill', 'none');
    ellipse.setAttribute('stroke', '#3498db');
    ellipse.setAttribute('stroke-width', String(lineThickness));
    ellipse.setAttribute('stroke-dasharray', '5,5');
    ellipse.setAttribute('opacity', '0.7');
    
    canvas.appendChild(ellipse);
    return ellipse;
}

function clearCanvas() {
    saveState();
    const elements = canvas.querySelectorAll('line, rect:not(#grid), ellipse, circle, polygon, path');
    elements.forEach(el => el.remove());
}

function selectElement(element) {
    deselectElement();
    selectedElement = element;
    element.classList.add('selected');
    
    const currentColor = element.getAttribute('stroke') || '#000000';
    const currentThickness = parseInt(element.getAttribute('stroke-width')) || 2;
    
    colorPicker.value = currentColor;
    thicknessPicker.value = currentThickness;
    thicknessValue.textContent = currentThickness;
    
    if (element.tagName === 'path') {
        showCurveControlPoints(element);
    }
    
    lineColor = currentColor;
    lineThickness = currentThickness;
}

function deselectElement() {
    if (selectedElement) {
        selectedElement.classList.remove('selected');
        selectedElement = null;
    }
}

function saveState() {
    const elements = canvas.querySelectorAll('line, rect:not(#grid), ellipse, path');
    const state = [];
    
    elements.forEach(el => {
        const clone = el.cloneNode(true);
        clone.classList.remove('selected');
        state.push(clone.outerHTML);
    });
    
    history.push(state);
    if (history.length > MAX_HISTORY) {
        history.shift();
    }
    
    updateUndoButton();
    console.log('Stare salvata. Istoric:', history.length);
}

function updateUndoButton() {
    undoBtn.disabled = history.length === 0;
}

function undo() {
    if (history.length === 0) {
        console.log('Niciun istoric disponibil pentru undo');
        return;
    }
    
    const previousState = history.pop();
    deselectElement();
    
    console.log('Undo - restaurez stare. Istoric ramas:', history.length);
    
    const elements = canvas.querySelectorAll('line, rect:not(#grid), ellipse, path');
    elements.forEach(el => el.remove());
    
    previousState.forEach(elementHTML => {
        const tempDiv = document.createElement('div');
        tempDiv.innerHTML = elementHTML;
        const element = tempDiv.firstChild;
        if (element) {
            canvas.appendChild(element);
        }
    });
    
    updateUndoButton();
}

function deleteSelected() {
    if (selectedElement) {
        saveState();
        selectedElement.remove();
        selectedElement = null;
    }
}

function showCurveControlPoints(pathElement) {
    document.querySelectorAll('.curve-point').forEach(circle => circle.remove());
    
    const pathData = pathElement.getAttribute('d');
    if (!pathData) return;
    
    const points = [];
    const regex = /[MQ]\s+([\d.-]+)\s+([\d.-]+)/g;
    let match;
    
    while ((match = regex.exec(pathData)) !== null) {
        points.push({
            x: parseFloat(match[1]),
            y: parseFloat(match[2])
        });
    }
    
    points.forEach((point, index) => {
        const circle = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
        circle.setAttribute('cx', point.x);
        circle.setAttribute('cy', point.y);
        circle.setAttribute('r', '4');
        circle.setAttribute('class', 'curve-point');
        circle.setAttribute('data-curve-index', index);
        circle.setAttribute('data-curve-id', pathElement.getAttribute('id') || 'curve-temp');
        
        circle.addEventListener('mousedown', (e) => {
            e.stopPropagation();
            selectedControlPoint = {
                circle: circle,
                index: index,
                pathElement: pathElement,
                originalPoints: points.map(p => ({x: p.x, y: p.y}))
            };
            circle.classList.add('dragging');
            isDrawing = true;
        });
        
        canvas.appendChild(circle);
    });
}

function saveAsImage(format) {
    const svgWidth = canvas.getAttribute('viewBox').split(' ')[2];
    const svgHeight = canvas.getAttribute('viewBox').split(' ')[3];
    
    const rasterCanvas = document.createElement('canvas');
    rasterCanvas.width = svgWidth;
    rasterCanvas.height = svgHeight;
    
    const ctx = rasterCanvas.getContext('2d');
    
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, rasterCanvas.width, rasterCanvas.height);
    
    let svgString = `<svg width="${svgWidth}" height="${svgHeight}" viewBox="0 0 ${svgWidth} ${svgHeight}" xmlns="http://www.w3.org/2000/svg">`;
    
    const elements = canvas.querySelectorAll('line, rect:not(#grid), ellipse, circle:not(.curve-point), path');
    
    elements.forEach(el => {
        const clone = el.cloneNode(true);
        clone.classList.remove('selected');
        clone.removeAttribute('data-curve-temp');
        clone.removeAttribute('data-curve-preview');
        svgString += clone.outerHTML;
    });
    
    svgString += '</svg>';
    
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml' });
    const svgUrl = URL.createObjectURL(svgBlob);
    
    const img = new Image();
    img.onload = function() {
        ctx.drawImage(img, 0, 0);
        
        rasterCanvas.toBlob(function(blob) {
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            const timestamp = new Date().toISOString().slice(0, 19).replace(/:/g, '-');
            link.href = url;
            link.download = `desen_${timestamp}.${format}`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
        }, format === 'png' ? 'image/png' : 'image/jpeg', 0.95);
        
        URL.revokeObjectURL(svgUrl);
    };
    
    img.onerror = function() {
        console.error('Error loading SVG as image');
        URL.revokeObjectURL(svgUrl);
    };
    
    img.src = svgUrl;
}

}); 

