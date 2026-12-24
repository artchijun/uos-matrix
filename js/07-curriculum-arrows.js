

// 고유 id 생성 함수
function generateUniqueId() {
    return 'c' + Date.now().toString(36) + Math.random().toString(36).substr(2, 6);
}
// courses 배열의 모든 교과목에 id가 없으면 자동 부여 및 yearSemester 형식 변환
function ensureCourseIds(arr) {
    arr.forEach(course => {
        if (!course.id) course.id = generateUniqueId();
        // yearSemester 형식 변환
        if (course.yearSemester) {
            course.yearSemester = formatYearSemester(course.yearSemester);
        }
    });
}

// 페이지 로드 시 모든 courses/initialCourses/버전 courses에 id 보장
window.addEventListener('DOMContentLoaded', function() {
    if (typeof ensureCourseIds === 'function') {
        if (typeof courses !== 'undefined') ensureCourseIds(courses);
        if (typeof initialCourses !== 'undefined') ensureCourseIds(initialCourses);
        if (typeof versions !== 'undefined') {
            Object.values(versions).forEach(v => {
                if (v.courses) ensureCourseIds(v.courses);
            });
        }
    }
});

// 이동된 교과목 정보를 가져오는 함수
function getMovedCoursesForGhost() {
    const movedCourses = [];
    
    // 같은 학년학기 내에서만 화살표 그리기
    // 현재 교과목들과 초기 교과목들을 비교하여 같은 학년학기 내에서 이동된 것들을 찾기 (id 기준)
    courses.forEach(currentCourse => {
        const initialCourse = initialCourses.find(ic => ic.id === currentCourse.id);
        // 같은 학년학기 내에서만 화살표 그리기
        if (initialCourse && initialCourse.yearSemester === currentCourse.yearSemester) {
            movedCourses.push({
                initialCourse: initialCourse,
                currentCourse: currentCourse
            });
        }
    });
    
    return movedCourses;
}

// 매트릭스 탭에서 이동된 교과목 정보를 가져오는 함수
function getMovedCoursesForMatrix() {
    const movedCourses = [];
    
    // 현재 교과목들과 초기 교과목들을 비교하여 순서가 변경된 것들을 찾기
    courses.forEach(currentCourse => {
        const initialCourse = initialCourses.find(ic => ic.id === currentCourse.id);
        if (initialCourse) {
            // 현재 위치와 초기 위치의 인덱스 비교
            const currentIndex = courses.indexOf(currentCourse);
            const initialIndex = initialCourses.indexOf(initialCourse);
            
            if (currentIndex !== initialIndex) {
                movedCourses.push({
                    initialCourse: initialCourse,
                    currentCourse: currentCourse,
                    initialIndex: initialIndex,
                    currentIndex: currentIndex
                });
            }
        }
    });
    
    return movedCourses;
}


// 화살표 초기화 함수
function clearMoveArrows() {
    const canvasContainer = document.getElementById('moveArrowsCanvas');
    if (canvasContainer) {
        canvasContainer.remove();
    }
    
    const hoverCanvas = document.getElementById('moveArrowsHoverCanvas');
    if (hoverCanvas) {
        hoverCanvas.remove();
    }
    
    // 애니메이션 중지
    if (window.arrowAnimationFrame) {
        cancelAnimationFrame(window.arrowAnimationFrame);
        window.arrowAnimationFrame = null;
    }
}

// 이동된 교과목 화살표 그리기 함수 (Canvas 기반)
function drawMoveArrows(movedCoursesForGhost) {
    const curriculumTable = document.querySelector('.curriculum-table');
    
    // 전역 변수에 저장 (리사이즈 시 재사용)
    window.movedCoursesForGhost = movedCoursesForGhost;
    
    if (!curriculumTable || movedCoursesForGhost.length === 0) {
        clearMoveArrows();
        return;
    }
    
    // 기본 Canvas 컨테이너 생성 (일반 화살표용)
    let canvasContainer = document.getElementById('moveArrowsCanvas');
    if (!canvasContainer) {
        canvasContainer = document.createElement('canvas');
        canvasContainer.id = 'moveArrowsCanvas';
        canvasContainer.style.position = 'absolute';
        canvasContainer.style.top = '0';
        canvasContainer.style.left = '0';
        canvasContainer.style.pointerEvents = 'none';
        canvasContainer.style.zIndex = '1';
        
        // 이수모형 컨테이너에 상대 위치 설정
        const curriculumContent = document.getElementById('curriculum');
        if (curriculumContent) {
            const tableContainer = curriculumContent.querySelector('.table-container');
            if (tableContainer) {
                tableContainer.style.position = 'relative';
                tableContainer.appendChild(canvasContainer);
            }
        }
    }
    
    // 호버용 Canvas 컨테이너 생성 (하이라이트된 화살표용 - 상위 레이어)
    let hoverCanvas = document.getElementById('moveArrowsHoverCanvas');
    if (!hoverCanvas) {
        hoverCanvas = document.createElement('canvas');
        hoverCanvas.id = 'moveArrowsHoverCanvas';
        hoverCanvas.style.position = 'absolute';
        hoverCanvas.style.top = '0';
        hoverCanvas.style.left = '0';
        hoverCanvas.style.pointerEvents = 'none';
        hoverCanvas.style.zIndex = '1000'; // 다른 요소들보다 위에 표시
        
        const curriculumContent = document.getElementById('curriculum');
        if (curriculumContent) {
            const tableContainer = curriculumContent.querySelector('.table-container');
            if (tableContainer) {
                tableContainer.appendChild(hoverCanvas);
            }
        }
    }
    
    // Canvas 크기 설정
    const tableContainer = document.querySelector('.curriculum-table').closest('.table-container');
    if (!tableContainer) return;

    // 캔버스는 표와 '같은 좌표계'에 있어야 스크롤/스케일/인쇄 확대에도 따라간다.
    // → 표의 직접 부모(모바일: map-stage, 데스크톱: 내부 스크롤 div)에 배치
    const tblEl = document.querySelector('.curriculum-table');
    const scrollHost = tblEl ? tblEl.parentElement : tableContainer;
    if (getComputedStyle(scrollHost).position === 'static') scrollHost.style.position = 'relative';
    if (canvasContainer.parentElement !== scrollHost) scrollHost.appendChild(canvasContainer);
    if (hoverCanvas.parentElement !== scrollHost) scrollHost.appendChild(hoverCanvas);
    // 앞서 그린 그림판이 상자를 떠받치고 있으면 표가 작아져도 줄지 않으므로 먼저 접는다
    canvasContainer.height = hoverCanvas.height = 0;
    // 비트맵 크기는 화면(rect)이 아니라 '콘텐츠 레이아웃' 크기로 (변환·스크롤과 무관)
    const layoutW = Math.max(scrollHost.scrollWidth, tblEl ? tblEl.offsetWidth : 0);
    const layoutH = Math.max(scrollHost.scrollHeight, tblEl ? tblEl.offsetHeight : 0);
    const containerRect = tableContainer.getBoundingClientRect();
    canvasContainer.width = layoutW;
    canvasContainer.height = layoutH;
    hoverCanvas.width = layoutW;
    hoverCanvas.height = layoutH;
    
    const ctx = canvasContainer.getContext('2d');
    const hoverCtx = hoverCanvas.getContext('2d');
    ctx.clearRect(0, 0, canvasContainer.width, canvasContainer.height);
    hoverCtx.clearRect(0, 0, hoverCanvas.width, hoverCanvas.height);
    
    // 화살표 데이터 저장 (호버 효과용)
    window.arrowData = [];
    
    movedCoursesForGhost.forEach((moveInfo, index) => {
        // 고스트 블럭 위치는 순전히 초기 상태로만 계산
        const originalCellId = getCurriculumCellId(moveInfo.initialCourse);
        const newCellId = getCurriculumCellId(moveInfo.currentCourse);
        
        // 실제로 위치가 다른 경우에만 화살표 그리기
        if (originalCellId !== newCellId) {
            const originalCell = document.getElementById(originalCellId);
            const newCell = document.getElementById(newCellId);
            
            if (originalCell && newCell) {
                drawArrowBetweenCells(ctx, containerRect, originalCell, newCell, index, moveInfo);
            }
        }
    });
    
    // 애니메이션 시작
    startArrowAnimation();
}

// Canvas 기반 화살표 호버 이벤트 설정
function setupArrowHoverEvents(fromGhostBlock, toCurrentBlock) {
    // 고스트 블럭 호버 시
    fromGhostBlock.addEventListener('mouseenter', function() {
        window.hoveredArrow = window.arrowData.find(arrow => 
            arrow.fromGhostBlock === fromGhostBlock
        );
        fromGhostBlock.classList.add('arrow-hover');
    });
    
    fromGhostBlock.addEventListener('mouseleave', function() {
        window.hoveredArrow = null;
        fromGhostBlock.classList.remove('arrow-hover');
    });
    
    // 현재 블럭 호버 시
    toCurrentBlock.addEventListener('mouseenter', function() {
        window.hoveredArrow = window.arrowData.find(arrow => 
            arrow.toCurrentBlock === toCurrentBlock
        );
        const arrow = window.arrowData.find(arrow => 
            arrow.toCurrentBlock === toCurrentBlock
        );
        if (arrow && arrow.fromGhostBlock) {
            arrow.fromGhostBlock.classList.add('arrow-hover');
        }
    });
    
    toCurrentBlock.addEventListener('mouseleave', function() {
        window.hoveredArrow = null;
        const arrow = window.arrowData.find(arrow => 
            arrow.toCurrentBlock === toCurrentBlock
        );
        if (arrow && arrow.fromGhostBlock) {
            arrow.fromGhostBlock.classList.remove('arrow-hover');
        }
    });
}

// 화살표 애니메이션
function startArrowAnimation() {
    let offset = 0;
    
    function animate() {
        const canvas = document.getElementById('moveArrowsCanvas');
        const hoverCanvas = document.getElementById('moveArrowsHoverCanvas');
        if (!canvas) return;
        
        const ctx = canvas.getContext('2d');
        const hoverCtx = hoverCanvas ? hoverCanvas.getContext('2d') : null;
        
        // 두 Canvas 모두 클리어
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        if (hoverCtx) {
            hoverCtx.clearRect(0, 0, hoverCanvas.width, hoverCanvas.height);
        }
        
        // 모든 화살표 그리기
        if (window.arrowData) {
            // 일반 화살표와 호버된 화살표 분리
            const normalArrows = [];
            const hoveredArrows = [];
            
            window.arrowData.forEach(arrow => {
                if (window.hoveredArrow === arrow) {
                    hoveredArrows.push(arrow);
                } else {
                    normalArrows.push(arrow);
                }
            });
            
            // 일반 화살표 그리기 (하위 Canvas)
            normalArrows.forEach(arrow => {
                drawArrow(ctx, arrow, offset, false);
            });
            
            // 호버된 화살표 그리기 (상위 Canvas)
            if (hoverCtx && hoveredArrows.length > 0) {
                hoveredArrows.forEach(arrow => {
                    drawArrow(hoverCtx, arrow, offset, true);
                });
            }
        }
        
        // 애니메이션 오프셋 업데이트
        offset += 0.2;
        if (offset >= 9) offset = 0;
        
        window.arrowAnimationFrame = requestAnimationFrame(animate);
    }
    
    // 화살표 그리기 헬퍼 함수
    function drawArrow(ctx, arrow, offset, isHovered) {
        // 선택된 스타일로 화살표 경로 계산 및 그리기
        const pathData = calculateArrowPath(arrow.fromX, arrow.fromY, arrow.toX, arrow.toY, arrowStyle);
        drawArrowPath(ctx, pathData);
        
        // 호버 상태에 따른 스타일
        if (isHovered) {
            ctx.strokeStyle = 'rgba(100, 100, 100, 1)'; // 적당히 진한 회색
            ctx.lineWidth = 1.2; // 살짝 두꺼운 선
            ctx.shadowColor = 'rgba(0, 0, 0, 0.2)';
            ctx.shadowBlur = 6;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 2;
        } else {
            ctx.strokeStyle = 'rgba(189, 189, 189, 0.85)';
            ctx.lineWidth = 1.2;
            ctx.shadowColor = 'transparent';
            ctx.shadowBlur = 0;
        }
        
        // 점선 패턴 설정 (애니메이션 효과)
        ctx.setLineDash([4, 5]);
        ctx.lineDashOffset = -offset;
        ctx.stroke();
        
        // 화살표 머리 그리기
        let angle;
        if (arrowStyle === 'straight-curve') {
            // straight-curve 스타일의 경우
            const dx = arrow.toX - arrow.fromX;
            const dy = arrow.toY - arrow.fromY;
            if (Math.abs(dy) > 300) {
                // 수직 거리가 300픽셀 이상이면 수직 방향
                angle = dy > 0 ? Math.PI / 2 : -Math.PI / 2; // 아래 또는 위
            } else {
                // 그 외의 경우 마지막 선분은 수평
                angle = dx > 0 ? 0 : Math.PI; // 오른쪽 또는 왼쪽
            }
        } else {
            // 다른 스타일의 경우 control point 기반 계산
            angle = Math.atan2(arrow.toY - arrow.cp2Y, arrow.toX - arrow.cp2X);
        }
        const arrowLength = isHovered ? 10 : 10;
        const arrowAngle = Math.PI / 6;
        
        // 그림자 설정 (화살표 머리용)
        if (isHovered) {
            ctx.shadowColor = 'rgba(0, 0, 0, 0.2)';
            ctx.shadowBlur = 6;
            ctx.shadowOffsetX = 0;
            ctx.shadowOffsetY = 2;
        }
        
        ctx.beginPath();
        ctx.moveTo(arrow.toX, arrow.toY);
        ctx.lineTo(
            arrow.toX - arrowLength * Math.cos(angle - arrowAngle),
            arrow.toY - arrowLength * Math.sin(angle - arrowAngle)
        );
        ctx.lineTo(
            arrow.toX - arrowLength * Math.cos(angle + arrowAngle),
            arrow.toY - arrowLength * Math.sin(angle + arrowAngle)
        );
        ctx.closePath();
        
        if (isHovered) {
            ctx.fillStyle = 'rgba(100, 100, 100, 1)'; // 적당히 진한 회색
        } else {
            ctx.fillStyle = 'rgba(189, 189, 189, 0.85)';
        }
        ctx.fill();
        
        // 그림자 제거
        ctx.shadowColor = 'transparent';
        ctx.shadowBlur = 0;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = 0;
    }
    
    animate();
}

// 화살표 스타일에 따른 경로 계산
function calculateArrowPath(fromX, fromY, toX, toY, style) {
    const deltaX = toX - fromX;
    const deltaY = toY - fromY;
    const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
    
    switch(style) {
        case 'straight':
            // 직선 화살표
            return {
                type: 'line',
                points: [fromX, fromY, toX, toY]
            };
            
        case 'curved':
            // 부드러운 곡선 화살표
            const cp1X = fromX + deltaX * 0.5;
            const cp1Y = fromY;
            const cp2X = toX - deltaX * 0.5;
            const cp2Y = toY;
            return {
                type: 'bezier',
                points: [fromX, fromY, cp1X, cp1Y, cp2X, cp2Y, toX, toY]
            };
            
        case 'straight-curve':
            // 직선 + 곡선 혼합 (현재 스타일)
            // 수직 거리가 300픽셀 이상이면 수직 연결로 처리
            if (Math.abs(deltaY) > 300) {
                return {
                    type: 'vertical-mixed',
                    straightLength: 20,
                    points: [fromX, fromY, toX, toY]
                };
            } else {
                return {
                    type: 'mixed',
                    straightLength: 20,
                    points: [fromX, fromY, toX, toY]
                };
            }
            
        case 'right-angle':
            // 직각 화살표
            const midX = fromX + deltaX / 2;
            return {
                type: 'polyline',
                points: [fromX, fromY, midX, fromY, midX, toY, toX, toY]
            };
            
        case 'smooth-right':
            // 부드러운 직각 화살표
            const radius = Math.min(15, Math.abs(deltaX) * 0.15, Math.abs(deltaY) * 0.15);
            return {
                type: 'smooth-right',
                radius: radius,
                points: [fromX, fromY, toX, toY]
            };
            
        case 'arc':
            // 호 형태 화살표
            return {
                type: 'arc',
                points: [fromX, fromY, toX, toY]
            };
            
        default:
            return calculateArrowPath(fromX, fromY, toX, toY, 'straight-curve');
    }
}

// 화살표 경로 그리기
function drawArrowPath(ctx, pathData) {
    ctx.beginPath();
    
    switch(pathData.type) {
        case 'line':
            ctx.moveTo(pathData.points[0], pathData.points[1]);
            ctx.lineTo(pathData.points[2], pathData.points[3]);
            break;
            
        case 'bezier':
            ctx.moveTo(pathData.points[0], pathData.points[1]);
            ctx.bezierCurveTo(
                pathData.points[2], pathData.points[3],
                pathData.points[4], pathData.points[5],
                pathData.points[6], pathData.points[7]
            );
            break;
            
        case 'mixed':
            const [fromX, fromY, toX, toY] = pathData.points;
            const deltaX = toX - fromX;
            const straightLen = pathData.straightLength;
            
            ctx.moveTo(fromX, fromY);
            const straightX1 = fromX + (deltaX > 0 ? straightLen : -straightLen);
            ctx.lineTo(straightX1, fromY);
            
            const straightX2 = toX - (deltaX > 0 ? straightLen : -straightLen);
            const cp1X = straightX1 + (deltaX > 0 ? 30 : -30);
            const cp2X = straightX2 - (deltaX > 0 ? 30 : -30);
            
            ctx.bezierCurveTo(cp1X, fromY, cp2X, toY, straightX2, toY);
            ctx.lineTo(toX, toY);
            break;
            
        case 'vertical-mixed':
            const [vfromX, vfromY, vtoX, vtoY] = pathData.points;
            const vdeltaY = vtoY - vfromY;
            const vstraightLen = pathData.straightLength;
            
            ctx.moveTo(vfromX, vfromY);
            // 수직으로 시작
            const straightY1 = vfromY + (vdeltaY > 0 ? vstraightLen : -vstraightLen);
            ctx.lineTo(vfromX, straightY1);
            
            // 중간 부분 - 베지어 곡선으로 연결
            const straightY2 = vtoY - (vdeltaY > 0 ? vstraightLen : -vstraightLen);
            const vcp1Y = straightY1 + (vdeltaY > 0 ? 30 : -30);
            const vcp2Y = straightY2 - (vdeltaY > 0 ? 30 : -30);
            
            ctx.bezierCurveTo(vfromX, vcp1Y, vtoX, vcp2Y, vtoX, straightY2);
            // 수직으로 끝
            ctx.lineTo(vtoX, vtoY);
            break;
            
        case 'polyline':
            ctx.moveTo(pathData.points[0], pathData.points[1]);
            for (let i = 2; i < pathData.points.length; i += 2) {
                ctx.lineTo(pathData.points[i], pathData.points[i + 1]);
            }
            break;
            
        case 'smooth-right':
            // 부드러운 직각 화살표
            const [fx, fy, tx, ty] = pathData.points;
            const dx = tx - fx;
            const dy = ty - fy;
            const r = pathData.radius;
            
            ctx.moveTo(fx, fy);
            
            if (Math.abs(dx) > Math.abs(dy) * 1.5) {
                // 수평 이동이 주요한 경우
                const midX = fx + dx * 0.7;
                
                ctx.lineTo(midX - r, fy);
                ctx.quadraticCurveTo(midX, fy, midX, fy + (dy > 0 ? r : -r));
                ctx.lineTo(midX, ty - (dy > 0 ? r : -r));
                ctx.quadraticCurveTo(midX, ty, midX + r, ty);
                ctx.lineTo(tx, ty);
            } else if (Math.abs(dy) > Math.abs(dx) * 1.5) {
                // 수직 이동이 주요한 경우
                const midY = fy + dy * 0.7;
                
                ctx.lineTo(fx, midY - r);
                ctx.quadraticCurveTo(fx, midY, fx + (dx > 0 ? r : -r), midY);
                ctx.lineTo(tx - (dx > 0 ? r : -r), midY);
                ctx.quadraticCurveTo(tx, midY, tx, midY + r);
                ctx.lineTo(tx, ty);
            } else {
                // 대각선 이동
                const midX = fx + dx * 0.6;
                const midY = fy + dy * 0.4;
                
                ctx.lineTo(midX - r, fy);
                ctx.quadraticCurveTo(midX, fy, midX, fy + (dy > 0 ? r : -r));
                ctx.lineTo(midX, midY);
                ctx.lineTo(midX, ty - (dy > 0 ? r : -r));
                ctx.quadraticCurveTo(midX, ty, midX + r, ty);
                ctx.lineTo(tx, ty);
            }
            break;
            
        case 'arc':
            const [arcFromX, arcFromY, arcToX, arcToY] = pathData.points;
            const arcDeltaX = arcToX - arcFromX;
            const arcDeltaY = arcToY - arcFromY;
            const controlDist = Math.sqrt(arcDeltaX * arcDeltaX + arcDeltaY * arcDeltaY) * 0.5;
            
            ctx.moveTo(arcFromX, arcFromY);
            ctx.quadraticCurveTo(
                arcFromX + arcDeltaX * 0.5 + arcDeltaY * 0.3,
                arcFromY + arcDeltaY * 0.5 - arcDeltaX * 0.3,
                arcToX, arcToY
            );
            break;
    }
}

// 스케일 팩터 캐시 (성능 최적화)
let cachedScaleFactor = null;
let scaleFactorCacheTime = 0;
const SCALE_CACHE_TTL = 1000; // 1초

// 스케일 팩터 감지 함수
function getTableScaleFactor() {
    const currentTime = Date.now();
    
    // 캐시된 값이 유효하면 재사용
    if (cachedScaleFactor !== null && (currentTime - scaleFactorCacheTime) < SCALE_CACHE_TTL) {
        return cachedScaleFactor;
    }
    
    const tableElement = document.querySelector('.curriculum-table');
    if (!tableElement) {
        cachedScaleFactor = 1;
        scaleFactorCacheTime = currentTime;
        return 1;
    }
    
    const computedStyle = window.getComputedStyle(tableElement);
    const transform = computedStyle.transform;
    let scaleFactor = 1;
    
    // transform matrix에서 스케일 값 추출
    if (transform && transform !== 'none') {
        const matrixMatch = transform.match(/matrix\(([^)]+)\)/);
        if (matrixMatch) {
            const values = matrixMatch[1].split(',').map(v => parseFloat(v.trim()));
            if (values.length >= 6) {
                scaleFactor = values[0]; // scaleX 값
            }
        }
    }
    
    // 캐시 업데이트
    cachedScaleFactor = scaleFactor;
    scaleFactorCacheTime = currentTime;
    
    return scaleFactor;
}

// 스케일 팩터 캐시 무효화 (화면 크기 변경이나 스케일 변경 시 호출)
function invalidateScaleFactorCache() {
    cachedScaleFactor = null;
    scaleFactorCacheTime = 0;
    console.log('🔄 스케일 팩터 캐시 무효화됨');
}

// 두 교과목 블럭 사이에 화살표 그리기 (Canvas 버전) - 개선됨
function drawArrowBetweenCells(ctx, containerRect, fromCell, toCell, index, moveInfo) {
    if (!ctx || !containerRect) {
        return;
    }
    
    // 고스트 블럭과 현재 교과목 블럭 찾기
    // 고스트 블럭을 찾을 때 해당 교과목의 고스트 블럭만 찾도록 수정
    const targetCourseName = moveInfo.currentCourse.courseName;
    const targetCourseId = moveInfo.currentCourse.id;
    
    // 고스트 블럭들 중에서 해당 교과목의 고스트 블럭 찾기
    const ghostBlocks = fromCell.querySelectorAll('.course-block.ghost');
    let fromGhostBlock = null;
    
    ghostBlocks.forEach(block => {
        // courseId로 정확히 매칭 (문자열로 변환하여 비교)
        if (block.dataset.courseId && block.dataset.courseId === String(targetCourseId)) {
            fromGhostBlock = block;
        }
    });
    
    // 현재 위치의 블럭 찾기
    const allBlocksInCell = toCell.querySelectorAll('.course-block:not(.ghost)');
    let toCurrentBlock = null;
    
    allBlocksInCell.forEach(block => {
        // courseId로 정확히 매칭 (문자열로 변환하여 비교)
        if (block.dataset.courseId && block.dataset.courseId === String(targetCourseId)) {
            toCurrentBlock = block;
        }
    });
    
    if (!fromGhostBlock || !toCurrentBlock) {
        // 디버깅: 매칭 실패 시 로그
        if (!fromGhostBlock) {
        }
        if (!toCurrentBlock) {
        }
        return;
    }
    
    const fromRect = fromGhostBlock.getBoundingClientRect();
    const toRect = toCurrentBlock.getBoundingClientRect();
    
    // 각 교과목 블럭의 중심 좌표
    const fromCenterX = fromRect.left + fromRect.width / 2;
    const fromCenterY = fromRect.top + fromRect.height / 2;
    const toCenterX = toRect.left + toRect.width / 2;
    const toCenterY = toRect.top + toRect.height / 2;
    
    // 화살표 시작점은 고스트 블럭 테두리, 끝점은 현재 블럭 테두리
    const fromEdge = getRectEdgePoint(fromRect, toCenterX, toCenterY);
    const toEdge = getRectEdgePoint(toRect, fromCenterX, fromCenterY);
    
    // 캔버스 자신의 화면 rect 를 기준으로 좌표 변환
    // (지도뷰 scale/translate 등 어떤 조상 변환에도 정확)
    const cvs = document.getElementById('moveArrowsCanvas');
    const cvsRect = cvs.getBoundingClientRect();
    const kx = cvsRect.width / (cvs.width || 1);
    const ky = cvsRect.height / (cvs.height || 1);
    const fromX = (fromEdge.x - cvsRect.left) / (kx || 1);
    const fromY = (fromEdge.y - cvsRect.top) / (ky || 1);
    const toX = (toEdge.x - cvsRect.left) / (kx || 1);
    const toY = (toEdge.y - cvsRect.top) / (ky || 1);
    
    // 연결점이 유효한지 확인
    if (isNaN(fromX) || isNaN(fromY) || isNaN(toX) || isNaN(toY)) {
        return;
    }
    
    const deltaX = toX - fromX;
    const deltaY = toY - fromY;
    const distance = Math.sqrt(deltaX * deltaX + deltaY * deltaY);
    
    // 블록 중심 간의 실제 수직 거리 계산
    const actualDeltaY = toCenterY - fromCenterY;
    
    // 연결점이 좌우 중심점인지 상하 중심점인지 판단
    // 블록 중심 간 수직 거리가 300픽셀 이상이면 수직 연결로 처리
    const isVerticalConnection = Math.abs(actualDeltaY) > 300 || Math.abs(deltaY) > Math.abs(deltaX);
    const roundness = 0.4; // vis-network와 동일한 roundness 값
    
    let cp1X, cp1Y, cp2X, cp2Y;
    
    if (!isVerticalConnection) {
        // 수평 연결 - 좌우 연결에 적합
        // 수평 직선 구간을 먼저 가진 후 곡선으로 연결
        const straightSectionLength = 30; // 직선 구간 길이 (픽셀)
        const curveControlOffset = Math.min(Math.abs(deltaX) * 0.3, 50); // 곡선 제어점 오프셋
        
        // 첫 번째 컨트롤 포인트 (시작점에서 수평 직선 구간만큼 이동)
        cp1X = fromX + (deltaX > 0 ? straightSectionLength : -straightSectionLength);
        cp1Y = fromY;
        
        // 두 번째 컨트롤 포인트 (끝점에서 수평 직선 구간만큼 이동)
        cp2X = toX - (deltaX > 0 ? straightSectionLength : -straightSectionLength);
        cp2Y = toY;
    } else {
        // 수직 연결 - 상하 연결에 적합
        const controlPointOffset = Math.abs(deltaY) * roundness;
        
        // 첫 번째 컨트롤 포인트 (시작점에서 수직으로 이동)
        cp1X = fromX;
        cp1Y = fromY + (deltaY > 0 ? controlPointOffset : -controlPointOffset);
        
        // 두 번째 컨트롤 포인트 (끝점에서 수직으로 이동)
        cp2X = toX;
        cp2Y = toY - (deltaY > 0 ? controlPointOffset : -controlPointOffset);
    }
    
    // 선택된 스타일로 화살표 경로 계산 및 그리기
    const pathData = calculateArrowPath(fromX, fromY, toX, toY, arrowStyle);
    drawArrowPath(ctx, pathData);
    
    // 화살표 스타일 설정
    ctx.strokeStyle = 'rgba(189, 189, 189, 0.85)';
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 5]); // 점선 패턴
    ctx.stroke();
    
    // 화살표 머리 그리기
    let angle;
    if (arrowStyle === 'straight-curve') {
        // straight-curve 스타일의 경우
        if (Math.abs(actualDeltaY) > 300) {
            // 블록 중심 간 수직 거리가 300픽셀 이상이면 수직 방향
            angle = actualDeltaY > 0 ? Math.PI / 2 : -Math.PI / 2; // 아래 또는 위
        } else {
            // 그 외의 경우 마지막 선분은 수평
            angle = deltaX > 0 ? 0 : Math.PI; // 오른쪽 또는 왼쪽
        }
    } else {
        // 다른 스타일의 경우 control point 기반 계산
        angle = Math.atan2(toY - cp2Y, toX - cp2X);
    }
    const arrowLength = 10;
    const arrowAngle = Math.PI / 6;
    
    ctx.beginPath();
    ctx.moveTo(toX, toY);
    ctx.lineTo(
        toX - arrowLength * Math.cos(angle - arrowAngle),
        toY - arrowLength * Math.sin(angle - arrowAngle)
    );
    ctx.lineTo(
        toX - arrowLength * Math.cos(angle + arrowAngle),
        toY - arrowLength * Math.sin(angle + arrowAngle)
    );
    ctx.closePath();
    ctx.fillStyle = 'rgba(189, 189, 189, 0.85)';
    ctx.fill();
    
    // 화살표 데이터 저장 (호버 효과용)
    window.arrowData.push({
        fromX, fromY, toX, toY,
        cp1X, cp1Y, cp2X, cp2Y,
        fromGhostBlock, toCurrentBlock,
        moveInfo
    });
    
    // 고스트 블럭과 현재 블럭에 호버 이벤트 추가
    setupArrowHoverEvents(fromGhostBlock, toCurrentBlock);
}

// 리사이즈 디바운스를 위한 타이머
let resizeTimer;



// 윈도우 리사이즈 시 이수모형표 전체 재렌더링 (디바운스 적용)
window.addEventListener('resize', function() {
    const curriculumTab = document.getElementById('curriculum');
    const curriculumTabBtn = document.querySelector('.tab-btn[onclick*="curriculum"]');
    
    // 이수모형 탭이 활성화되어 있는지 확인
    if ((curriculumTab && curriculumTab.style.display !== 'none') || 
        (curriculumTabBtn && curriculumTabBtn.classList.contains('active'))) {
        
        // 이전 타이머 취소
        clearTimeout(resizeTimer);
        
        // 디바운스로 리사이즈 완료 후 전체 재렌더링
        resizeTimer = setTimeout(() => {
            // 스케일 팩터 캐시 무효화
            invalidateScaleFactorCache();
            
            // 이수모형표 전체 재렌더링
            renderCurriculumTable();
        }, 250);
    }
});

// ResizeObserver를 사용한 더 정확한 크기 변경 감지
let resizeObserver = null;

function initResizeObserver() {
    const curriculumContent = document.getElementById('curriculum');
    if (!curriculumContent) {
        return;
    }
    
    // 기존 observer가 있으면 안전하게 해제
    if (resizeObserver) {
        try {
            // ResizeObserver 인스턴스인지 확인하고 null이 아닌지 확인
            if (resizeObserver && resizeObserver instanceof ResizeObserver && typeof resizeObserver.disconnect === 'function') {
                resizeObserver.disconnect();
            }
        } catch (e) {
            // 오류 무시 - Chrome 확장 프로그램과의 충돌 가능성
            console.debug('ResizeObserver disconnect error (ignored):', e);
        }
        resizeObserver = null;
    }
    
    // ResizeObserver가 지원되는지 확인
    if (typeof ResizeObserver !== 'undefined') {
        try {
            // 폭이 바뀌면 표를 다시 그리고, 높이만 바뀌면 화살표만 고친다.
            // 높이 때문에 표를 다시 그리면 끌고 있던 과목이 사라져 놓을 수 없게 된다
            let drawnWidth = curriculumContent.clientWidth;
            resizeObserver = new ResizeObserver(entries => {
                const curriculumTab = document.getElementById('curriculum');
                const curriculumTabBtn = document.querySelector('.tab-btn[onclick*="curriculum"]');
                
                // 이수모형 탭이 활성화되어 있는지 확인
                if ((curriculumTab && curriculumTab.style.display !== 'none') || 
                    (curriculumTabBtn && curriculumTabBtn.classList.contains('active'))) {
                    
                    // 디바운스 처리
                    clearTimeout(resizeTimer);
                    
                    resizeTimer = setTimeout(() => {
                        const width = curriculumContent.clientWidth;
                        if (!width) return;
                        if (Math.abs(width - drawnWidth) < 2) return isFitActive() ? scheduleFit() : drawMoveArrows(getMovedCoursesForGhost());
                        drawnWidth = width;
                        renderCurriculumTable();
                    }, 250);
                }
            });
            
            // curriculum 컨텐츠 관찰 시작
            resizeObserver.observe(curriculumContent);
        } catch (e) {
            resizeObserver = null;
        }
    } else {
        console.info('ResizeObserver not supported, using window resize event as fallback');
    }
}

// DOM 로드 완료 시 ResizeObserver 초기화
document.addEventListener('DOMContentLoaded', function() {
    // 약간의 지연을 두고 초기화 (다른 확장 프로그램과의 충돌 방지)
    setTimeout(() => {
        try {
            initResizeObserver();
        } catch (e) {
        }
    }, 100);
});

// 페이지 언로드 시 ResizeObserver 정리
window.addEventListener('beforeunload', function() {
    if (resizeObserver) {
        try {
            // ResizeObserver 인스턴스인지 확인하고 null이 아닌지 확인
            if (resizeObserver && resizeObserver instanceof ResizeObserver && typeof resizeObserver.disconnect === 'function') {
                resizeObserver.disconnect();
            }
            resizeObserver = null;
        } catch (e) {
            // 오류 무시 - Chrome 확장 프로그램과의 충돌 가능성
            console.debug('ResizeObserver cleanup error (ignored):', e);
        }
    }
});

function getRectEdgePoint(rect, targetX, targetY) {
    // rect: getBoundingClientRect() 결과, targetX/Y: 연결하려는 반대편 중심
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const dx = targetX - cx;
    const dy = targetY - cy;
    
    // 방향 판단: 수평 거리가 수직 거리보다 크면 좌우 연결, 아니면 상하 연결
    if (Math.abs(dx) > Math.abs(dy)) {
        // 좌우 연결 - 좌측 또는 우측 중심점
        if (dx > 0) {
            // 우측 중심점
            return {
                x: rect.right,
                y: cy
            };
        } else {
            // 좌측 중심점
            return {
                x: rect.left,
                y: cy
            };
        }
    } else {
        // 상하 연결 - 상단 또는 하단 중심점
        if (dy > 0) {
            // 하단 중심점
            return {
                x: cx,
                y: rect.bottom
            };
        } else {
            // 상단 중심점
            return {
                x: cx,
                y: rect.top
            };
        }
    }
}
