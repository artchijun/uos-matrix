
// 공통가치대응 테이블 렌더링 (교과목 블럭 포함, 실제 데이터 연동)
function renderCommonValuesTable() {
    // 셀 편집 중일 때는 렌더링하지 않음 (복원 시에는 제외)
    if (isCommonValuesCellEditing && !window.isRestoringVersion) {
        return;
    }
    
    // 편집 중인 셀이 있는지 확인 (복원 시에는 제외)
    const editingCells = document.querySelectorAll('#commonValuesTable .editing-cell');
    if (editingCells.length > 0 && !window.isRestoringVersion) {
        return;
    }
    
    // 공통가치대응 탭이 활성화되어 있지 않으면 렌더링하지 않음 (복원 시에는 제외)
    const commonValuesTab = document.getElementById('commonValuesTab');
    if (commonValuesTab && !commonValuesTab.classList.contains('active') && !window.isRestoringVersion) {
        return;
    }
    
    // 공통가치대응 제목 업데이트 (편집 중이 아닐 때만)
    const titleElement = document.getElementById('commonValuesTitle');
    if (titleElement && titleElement.contentEditable !== 'true') {
        // localStorage 사용 안 함 - 버전 데이터에서 가져오기
        const versionTitle = versions[currentVersion]?.commonValuesTab?.commonValuesTitleText;
        if (versionTitle) {
            titleElement.textContent = versionTitle;
        } else {
            titleElement.textContent = '공통가치대응';
        }
    }
    
/// ... existing code ...

// 폴리곤 선택 상태 관리 (전역)
let selectedCommonValuesBlob = null;
window.selectedCommonValuesBlob = null;
const commonValuesBlobData = {};

// 그룹명 사용자 지정 매핑
let commonValuesGroupNames = {
    value1: '환경의 지속가능성',
    value2: '미래기술의 활용',
    value3: '창의적 문제해결'
};
// VALUE별 교과목 id 목록 (전역)
let valueCourseIds = { value1: [], value2: [], value3: [] };
const valueKeys = ['value1', 'value2', 'value3'];
let groupLabelPositions = new Map(); // 그룹 라벨 위치 저장 {groupKey -> {x, y, width, height}}

function renderCommonValuesNetworkGraph() {
    const container = document.getElementById('commonValuesNetworkGraph');
    if (!container) return;

    // VALUE1,2,3에 포함된 교과목 id를 모두 모은다
    const subjectTypes = [
        '설계', '디지털', '역사', '이론', '도시', '사회', '기술', '실무', '비교과'
    ];
    
    // commonValuesCopiedBlocks 구조 확인
    
    // 전역 valueCourseIds 초기화
    valueCourseIds = { value1: [], value2: [], value3: [] };
    
    subjectTypes.forEach(subjectType => {
        valueKeys.forEach(key => {
            if (commonValuesCopiedBlocks[subjectType] && Array.isArray(commonValuesCopiedBlocks[subjectType][key])) {
                valueCourseIds[key].push(...commonValuesCopiedBlocks[subjectType][key]);
            }
        });
    });
    // 중복 제거
    valueKeys.forEach(key => {
        valueCourseIds[key] = Array.from(new Set(valueCourseIds[key]));
    });
    
    const isEmpty = valueKeys.every(key => valueCourseIds[key].length === 0);
    container.classList.toggle('is-empty', isEmpty);
    if (isEmpty) {
        container.style.display = 'block';
        container.innerHTML = '<strong>아직 공통가치에 배정된 과목이 없습니다.</strong><br>「표 수정 켜기」를 누르고 아래 표에서 과목을 공통가치 칸으로 끌어다 놓으면 관계 그래프가 나타납니다.';
        return;
    }
    
    // 비교과 노드 ID 누락 검사 및 자동 복구
    const allExtracurricularIds = [];
    Object.values(valueCourseIds).forEach(ids => {
        ids.forEach(id => {
            if (id.startsWith('extracurricular-') && !allExtracurricularIds.includes(id)) {
                allExtracurricularIds.push(id);
            }
        });
    });
    
    // extracurricularNameMap에 없는 ID 자동 생성
    const missingNameMappings = allExtracurricularIds.filter(id => 
        !window.extracurricularNameMap || !window.extracurricularNameMap[id]
    );
    
    if (missingNameMappings.length > 0) {
        missingNameMappings.forEach(id => {
            if (!window.extracurricularNameMap) {
                window.extracurricularNameMap = {};
            }
            window.extracurricularNameMap[id] = id.replace('extracurricular-', '');
        });
    }

    // 노드: 교과목만 추가 (VALUE1,2,3 노드 제거)
    const nodes = [];
    const nodeIdSet = new Set();
    valueKeys.forEach(key => {
        valueCourseIds[key].forEach((id, idx) => {
            if (!nodeIdSet.has(id)) {
                // 비교과 블럭 처리
                if (id.startsWith('extracurricular-')) {
                    const name = window.extracurricularNameMap ? window.extracurricularNameMap[id] : id.replace('extracurricular-', '');
                    
                    // 🔍 비교과 노드 생성 검증
                    if (!name || name.trim() === '') {
                        return; // 이 노드 스킵
                    }
                    
                    const { subjectTypeColors, categoryColors } = generateColorLegend();
                    
                    let nodeColor = {};
                    if (colorModeBySubjectType) {
                        nodeColor.background = subjectTypeColors['비교과'] || '#f1f8e9';
                        nodeColor.border = '#757575';
                    } else {
                        nodeColor.background = categoryColors['기타'] || '#f3e5f5';
                        nodeColor.border = '#7b1fa2';
                    }
                    
                    nodes.push({
                        id: id,
                        label: name,
                        group: key,
                        shape: 'box',
                        color: {
                            background: nodeColor.background,
                            border: nodeColor.border
                        },
                        font: {
                            color: '#343a40',
                            size: 14,
                            face: 'arial'
                        },
                        fixed: false,
                        isExtracurricular: true // 비교과 노드 표시
                    });
                    nodeIdSet.add(id);
                } else {
                    // 일반 교과목 처리
                    const course = courses.find(c => c.id === id);
                    if (!course) {
                        // Course not found for courseId
                    }
                    if (course) {
                    let nodeColor = {};
                    const { subjectTypeColors, categoryColors } = generateColorLegend();
                    
                    if (colorModeBySubjectType) {
                        // 과목분류별 색상
                        nodeColor.background = subjectTypeColors[course.subjectType] || '#f5f5f5';
                        // 테두리는 배경색보다 진한 색으로
                        const borderColors = {
                            '설계': '#9e9e9e',
                            '디지털': '#a1887f',
                            '역사': '#d84315',
                            '이론': '#00897b',
                            '도시': '#c2185b',
                            '사회': '#5e35b1',
                            '기술': '#ef6c00',
                            '실무': '#43a047',
                            '비교과': '#757575'
                        };
                        nodeColor.border = borderColors[course.subjectType] || '#757575';
                    } else {
                        // 구분별 색상
                        nodeColor.background = categoryColors[course.category] || '#f8f9fa';
                        // 테두리는 배경색보다 진한 색으로
                        const borderColors = {
                            '교양': '#6c757d',
                            '건축적사고': '#1976d2',
                            '설계': '#c62828',
                            '기술': '#f57c00',
                            '실무': '#388e3c',
                            '기타': '#7b1fa2'
                        };
                        nodeColor.border = borderColors[course.category] || '#6c757d';
                    }
                    // 그룹 라벨 위치 기준으로 노드 초기 위치 배치 (라벨 아래쪽, x축으로 분산)
                    let initX = undefined, initY = undefined;
                    if (typeof groupLabelPositions !== 'undefined' && groupLabelPositions[key]) {
                        // 더 나은 초기 배치: 원형 패턴으로 배치 (간격 확대)
                        const totalNodes = valueCourseIds[key].length;
                        const radius = Math.max(120, totalNodes * 25); // 노드 수에 따라 반지름 조정 (간격 확대)
                        const angleStep = (2 * Math.PI) / totalNodes;
                        const angle = idx * angleStep;
                        
                        // 원형 배치로 초기 위치 계산 (더 넓은 간격)
                        initX = groupLabelPositions[key].x + Math.cos(angle) * radius;
                        initY = groupLabelPositions[key].y + 120 + Math.sin(angle) * radius;
                        
                        // 속하지 않은 그룹 폴리곤(hull)과 일정 거리 이상 떨어지도록 위치 조정
                        valueKeys.forEach(otherKey => {
                            if (otherKey !== key && commonValuesBlobData[otherKey]) {
                                // hull 경계와의 최소 거리 계산
                                const hull = commonValuesBlobData[otherKey];
                                let minDist = Infinity;
                                hull.forEach(pt => {
                                    const dx = initX - pt.x;
                                    const dy = initY - pt.y;
                                    const dist = Math.sqrt(dx*dx + dy*dy);
                                    if (dist < minDist) minDist = dist;
                                });
                                // 만약 너무 가까우면(120px 미만) hull 바깥 방향으로 밀어냄
                                if (minDist < 120) {
                                    // hull 중심 계산
                                    let hullCenterX = 0, hullCenterY = 0;
                                    hull.forEach(pt => { hullCenterX += pt.x; hullCenterY += pt.y; });
                                    hullCenterX /= hull.length; hullCenterY /= hull.length;
                                    // 바깥 방향으로 120-minDist 만큼 이동
                                    const dx = initX - hullCenterX;
                                    const dy = initY - hullCenterY;
                                    const len = Math.sqrt(dx*dx + dy*dy) || 1;
                                    initX += (dx/len) * (120-minDist);
                                    initY += (dy/len) * (120-minDist);
                                }
                            }
                        });
                    }
                    nodes.push({
                        id: course.id,
                        label: course.courseName,
                        group: key,
                        shape: 'box',
                        color: {
                            background: nodeColor.background,
                            border: nodeColor.border
                        },
                        font: {
                            color: '#343a40',
                            size: 14,
                            face: 'arial'
                        },
                        x: initX,
                        y: initY,
                        fixed: false,
                        subjectType: course.subjectType,
                        category: course.category
                    });
                    nodeIdSet.add(id);
                    }
                }
            }
        });
    });
    
    // 비교과 텍스트를 노드로 추가 (VALUE 셀)
    valueKeys.forEach(key => {
        // extracurricularTexts 처리
        if (extracurricularTexts[key] && extracurricularTexts[key].length > 0) {
            extracurricularTexts[key].forEach((text, idx) => {
                const nodeId = `extracurricular-${key}-${idx}`;
                if (!nodeIdSet.has(nodeId)) {
                    const { subjectTypeColors, categoryColors } = generateColorLegend();
                    let nodeColor = {};
                    if (colorModeBySubjectType) {
                        nodeColor.background = subjectTypeColors['비교과'] || '#f1f8e9';
                        nodeColor.border = '#757575';
                    } else {
                        nodeColor.background = categoryColors['기타'] || '#f3e5f5';
                        nodeColor.border = '#7b1fa2';
                    }
                    
                    // 그룹 라벨 위치 기준으로 노드 초기 위치 배치
                    let initX = undefined, initY = undefined;
                    if (typeof groupLabelPositions !== 'undefined' && groupLabelPositions[key]) {
                        const courseNodeCount = valueCourseIds[key].length;
                        const totalExtracurricular = extracurricularTexts[key].length;
                        const totalNodes = courseNodeCount + totalExtracurricular;
                        
                        // 원형 배치로 초기 위치 계산 (교과목 노드들 바깥쪽에 배치)
                        const baseRadius = Math.max(120, courseNodeCount * 25);
                        const radius = baseRadius + 60; // 교과목 노드들보다 바깥쪽에 배치 (간격 확대)
                        const angleStep = (2 * Math.PI) / totalExtracurricular;
                        const angle = idx * angleStep;
                        
                        initX = groupLabelPositions[key].x + Math.cos(angle) * radius;
                        initY = groupLabelPositions[key].y + 100 + Math.sin(angle) * radius;
                    }
                    
                    nodes.push({
                        id: nodeId,
                        label: text,
                        group: key,
                        shape: 'box',
                        color: {
                            background: nodeColor.background,
                            border: nodeColor.border
                        },
                        font: {
                            color: '#343a40',
                            size: 14,
                            face: 'arial'
                        },
                        x: initX,
                        y: initY,
                        fixed: false,
                        isExtracurricular: true // 비교과 노드 표시
                    });
                    nodeIdSet.add(nodeId);
                }
            });
        }
        
        // extracurricularBlocks 처리 (비교과 블럭)
        if (extracurricularBlocks[key] && extracurricularBlocks[key].length > 0) {
            extracurricularBlocks[key].forEach((name, idx) => {
                const nodeId = `extracurricular-block-${key}-${idx}`;
                if (!nodeIdSet.has(nodeId)) {
                    const { subjectTypeColors, categoryColors } = generateColorLegend();
                    let nodeColor = {};
                    if (colorModeBySubjectType) {
                        nodeColor.background = subjectTypeColors['비교과'] || '#f1f8e9';
                        nodeColor.border = '#757575';
                    } else {
                        nodeColor.background = categoryColors['기타'] || '#f3e5f5';
                        nodeColor.border = '#7b1fa2';
                    }
                    
                    // 그룹 라벨 위치 기준으로 노드 초기 위치 배치
                    let initX = undefined, initY = undefined;
                    if (typeof groupLabelPositions !== 'undefined' && groupLabelPositions[key]) {
                        const courseNodeCount = valueCourseIds[key].length;
                        const extracurricularTextCount = extracurricularTexts[key] ? extracurricularTexts[key].length : 0;
                        const extracurricularStartIdx = courseNodeCount + extracurricularTextCount + idx;
                        initX = groupLabelPositions[key].x + (extracurricularStartIdx * 60) - (30 * (courseNodeCount + extracurricularTextCount + extracurricularBlocks[key].length));
                        initY = groupLabelPositions[key].y + 80;
                    }
                    
                    nodes.push({
                        id: nodeId,
                        label: name,
                        group: key,
                        shape: 'box',
                        color: {
                            background: nodeColor.background,
                            border: nodeColor.border
                        },
                        font: {
                            color: '#343a40',
                            size: 14,
                            face: 'arial'
                        },
                        x: initX,
                        y: initY,
                        fixed: false,
                        isExtracurricular: true // 비교과 노드 표시
                    });
                    nodeIdSet.add(nodeId);
                }
            });
        }
    });
    
    // 비교과 병합 셀의 텍스트는 노드로 추가하지 않음 (처음 추가할 때는 노드 생성 안함)
    /*
    if (extracurricularMergedTexts && extracurricularMergedTexts.length > 0) {
        extracurricularMergedTexts.forEach((text, idx) => {
            const nodeId = `extracurricular-merged-${idx}`;
            if (!nodeIdSet.has(nodeId)) {
                const { subjectTypeColors, categoryColors } = generateColorLegend();
                let nodeColor = {};
                if (colorModeBySubjectType) {
                    nodeColor.background = subjectTypeColors['비교과'] || '#f1f8e9';
                    nodeColor.border = '#757575';
                } else {
                    nodeColor.background = categoryColors['기타'] || '#f3e5f5';
                    nodeColor.border = '#7b1fa2';
                }
                
                nodes.push({
                    id: nodeId,
                    label: text,
                    group: 'merged', // 병합 셀의 텍스트는 별도 그룹
                    shape: 'box',
                    color: {
                        background: nodeColor.background,
                        border: nodeColor.border
                    },
                    font: {
                        color: '#343a40',
                        size: 14,
                        face: 'arial'
                    },
                    fixed: false,
                    isExtracurricular: true // 비교과 노드 표시
                });
                nodeIdSet.add(nodeId);
            }
        });
    }
    */
    
    // 생성된 노드 수 확인

    // 생성된 노드 수 확인

    // 엣지: 같은 학년-학기 내 교과목끼리만 연결
    const edges = [];
    // 모든 노드(course) 정보를 id로 빠르게 참조
    const nodeCourseMap = {};
    nodes.forEach(n => {
        const course = courses.find(c => c.id === n.id);
        if (course) nodeCourseMap[n.id] = course;
    });
    // yearSemester별로 그룹화
    const yearSemesterGroups = {};
    nodes.forEach(n => {
        const course = nodeCourseMap[n.id];
        if (course && course.yearSemester) {
            if (!yearSemesterGroups[course.yearSemester]) yearSemesterGroups[course.yearSemester] = [];
            yearSemesterGroups[course.yearSemester].push(n.id);
        }
    });
    // 각 yearSemester 그룹 내에서 모든 쌍 연결 (단, 자기 자신 제외)
    Object.entries(yearSemesterGroups).forEach(([yearSemester, groupIds]) => {
        for (let i = 0; i < groupIds.length; i++) {
            for (let j = i + 1; j < groupIds.length; j++) {
                // 같은 학년-학기 연결은 더 두껍게, yearSemester 텍스트 팝업
                edges.push({ from: groupIds[i], to: groupIds[j], width: 3, title: yearSemester });
                edges.push({ from: groupIds[j], to: groupIds[i], width: 3, title: yearSemester });
            }
        }
    });

    // 추가: 같은 과목분류를 가지지만 다른 value 그룹에 속한 노드들을 점선으로 연결
    const subjectTypeGroups = {};
    nodes.forEach(n => {
        const course = nodeCourseMap[n.id];
        if (course && course.subjectType) {
            if (!subjectTypeGroups[course.subjectType]) subjectTypeGroups[course.subjectType] = [];
            subjectTypeGroups[course.subjectType].push(n.id);
        }
    });
    
    // 각 과목분류 그룹 내에서 다른 value 그룹에 속한 노드들만 연결
    Object.entries(subjectTypeGroups).forEach(([subjectType, nodeIds]) => {
        if (nodeIds.length > 1) {
            for (let i = 0; i < nodeIds.length; i++) {
                for (let j = i + 1; j < nodeIds.length; j++) {
                    const nodeId1 = nodeIds[i];
                    const nodeId2 = nodeIds[j];
                    
                    // 각 노드가 속한 value 그룹 찾기
                    let node1ValueGroup = null;
                    let node2ValueGroup = null;
                    
                    for (const [valueKey, valueNodeIds] of Object.entries(valueCourseIds)) {
                        if (valueNodeIds.includes(nodeId1)) node1ValueGroup = valueKey;
                        if (valueNodeIds.includes(nodeId2)) node2ValueGroup = valueKey;
                    }
                    
                    // 다른 value 그룹에 속한 경우에만 점선으로 연결
                    if (node1ValueGroup && node2ValueGroup && node1ValueGroup !== node2ValueGroup) {
                        edges.push({
                            from: nodeId1,
                            to: nodeId2,
                            dashes: true,  // 점선
                            width: 1.5,
                            color: { color: '#9e9e9e', opacity: 0.5 },
                            title: `${subjectType}`,
                            arrows: { 
                                to: { enabled: true, scaleFactor: 0.35 },
                                from: { enabled: true, scaleFactor: 0.35 }
                            },
                            smooth: { type: 'curvedCW', roundness: 0.2 }
                        });
                    }
                }
            }
        }
    });
    
    // 추가: 비교과 노드들 사이의 분야연결엣지 (점선) 생성
    const extracurricularGroups = {};
    nodes.forEach(n => {
        if (n.isExtracurricular && n.group) {
            if (!extracurricularGroups[n.group]) extracurricularGroups[n.group] = [];
            extracurricularGroups[n.group].push(n.id);
        }
    });
    
    // 비교과 노드들을 서로 다른 그룹끼리 점선으로 연결
    const extracurricularGroupKeys = Object.keys(extracurricularGroups);
    if (extracurricularGroupKeys.length > 1) {
        for (let i = 0; i < extracurricularGroupKeys.length; i++) {
            for (let j = i + 1; j < extracurricularGroupKeys.length; j++) {
                const group1 = extracurricularGroupKeys[i];
                const group2 = extracurricularGroupKeys[j];
                const group1Nodes = extracurricularGroups[group1];
                const group2Nodes = extracurricularGroups[group2];
                
                // 각 그룹의 노드들을 서로 연결
                group1Nodes.forEach(nodeId1 => {
                    group2Nodes.forEach(nodeId2 => {
                        edges.push({
                            from: nodeId1,
                            to: nodeId2,
                            dashes: true,  // 점선
                            width: 1.5,
                            color: { color: '#9e9e9e', opacity: 0.5 },
                            title: `비교과 연결`,  // VALUE 구분 제거
                            isExtracurricular: true,  // 비교과 엣지 표시
                            arrows: { 
                                to: { enabled: true, scaleFactor: 0.35 },
                                from: { enabled: true, scaleFactor: 0.35 }
                            },
                            smooth: { type: 'curvedCW', roundness: 0.3 }
                        });
                    });
                });
            }
        }
    }

    // 네트워크 옵션 (vis-network 기본 스타일 완전 제어)
    const options = {
        nodes: {
            chosen: {
                node: function(values, id, selected, hovering) {
                    // 그룹 노드인지 확인 (그룹 노드는 선택 효과 비활성화)
                    const node = network.body.data.nodes.get(id);
                    if (node && node.isGroup) {
                        // 그룹 노드는 선택/호버 효과 없음
                        return;
                    }
                    
                    // font 객체가 없으면 기본값으로 초기화
                    if (!values.font || typeof values.font !== 'object') {
                        values.font = {
                            color: '#343a40',
                            size: 14,
                            face: 'arial'
                        };
                    }
                    
                    // 기본 스타일 유지 (배경색은 변경하지 않음)
                    if (selected) {
                        // values.borderColor = '#454545ff';  // 검은색으로 선택 상태 표시
                        values.borderWidth = 3;
                        values.font.color = '#020202ff';
                    } else if (hovering) {
                        values.borderColor = values.color && values.color.border ? values.color.border : '#01579b';  // 원래 노드의 테두리 색상 유지
                        values.borderWidth = 2;
                        values.font.color = values.color && values.color.border ? values.color.border : '#01579b';
                    } else {
                        // 기본 상태에서는 그룹별 색상 유지 (배경색은 그대로)
                        values.borderColor = values.color && values.color.border ? values.color.border : '#01579b';
                        values.borderWidth = 1;
                        values.font.color = values.color && values.color.border ? values.color.border : '#01579b';
                    }
                    // 배경색은 절대 변경하지 않음 - 원래 그룹 색상 유지
                }
            },
            shadow: {
                enabled: true,
                color: 'rgba(0,0,0,0.3)',
                size: 8,
                x: 2,
                y: 2
            },
            borderWidth: 1,
            borderWidthSelected: 4
        },
        // groups 설정 제거 - 노드별로 개별 색상 적용
        // 엣지 설정 (vis-network 기본 스타일 완전 제어)
        edges: {
            color: { 
                color: '#bdbdbd', 
                highlight: '#0d30be',  // 호버 시 파란색
                hover: '#bdbdbd'       // 호버 시 파란색
            },
            chosen: {
                edge: function(values, id, selected, hovering) {
                    // 🔧 엣지 정보 가져오기
                    const edge = network.body.data.edges.get(id);
                    const isDashedEdge = edge && edge.dashes === true;
                    
                    if (selected) {
                        if (edge.isExtracurricular) {
                            // 비교과 엣지: 비교과 테마색 사용
                            values.color = '#8bc34a';
                        } else if (isDashedEdge && edge.title) {
                            // 🔧 점선 엣지: 과목분류색 사용
                            const subjectType = edge.title.trim();
                            const subjectTypeBorderColors = {
                                '설계': '#9e9e9e',
                                '디지털': '#a1887f',
                                '역사': '#d84315',
                                '이론': '#00897b',
                                '도시': '#c2185b',
                                '사회': '#5e35b1',
                                '기술': '#ef6c00',
                                '실무': '#43a047',
                                '비교과': '#8bc34a'
                            };
                            values.color = subjectTypeBorderColors[subjectType] || '#4caf50';
                        } else {
                            values.color = '#515151ff';  // 일반 엣지 선택 시
                        }
                        values.width = 3;
                    } else if (hovering) {
                        if (edge.isExtracurricular) {
                            // 비교과 엣지 호버: 비교과 테마색 사용
                            values.color = '#8bc34a';
                        } else if (isDashedEdge && edge.title) {
                            // 🔧 점선 엣지 호버: 과목분류색 사용 (약간 밝게)
                            const subjectType = edge.title.trim();
                            const subjectTypeLightColors = {
                                '설계': '#9e9e9e',
                                '디지털': '#a1887f',
                                '역사': '#d84315',
                                '이론': '#00897b',
                                '도시': '#c2185b',
                                '사회': '#5e35b1',
                                '기술': '#ef6c00',
                                '실무': '#43a047',
                                '비교과': '#8bc34a'
                            };
                            values.color = subjectTypeLightColors[subjectType] || '#282828ff';
                        } else {
                            values.color = '#292929ff';  // 일반 엣지 호버 시
                        }
                        values.width = 2;
                    } else {
                        values.color = '#bdbdbd';  // 기본 회색
                        values.width = 1;
                    }
                }
            },
            arrows: { 
                to: { enabled: true, scaleFactor: 0.35 },
                from: { enabled: true, scaleFactor: 0.35 }
            },
            smooth: { type: 'cubicBezier', forceDirection: 'horizontal', roundness: 0.4 },
            length: 20 // 엣지 길이 더 길게
        },
        layout: {
            improvedLayout: true,
            hierarchical: false,
        },
        physics: {
            enabled: true,
            barnesHut: {
                gravitationalConstant: -5000, // 🌟 더 강한 반발력으로 노드 간격 증가
                centralGravity: 0.1, // 🌟 중앙 중력을 더 줄여서 분산도 증가
                springLength: 250, // 🌟 스프링 길이를 더 늘려서 노드간 거리 증가
                springConstant: 0.001, // 🌟 스프링 상수 조정
                damping: 0.7, // 🌟 감쇠 조정
                avoidOverlap: 1.2 // 🌟 겹침 방지 강화
            },
            stabilization: { 
                enabled: false // 안정화 비활성화 - 노드가 계속 움직임
            },
            minVelocity: 0.01, // 최소 속도를 매우 낮게 설정
            maxVelocity: 50, // 최대 속도 제한
            adaptiveTimestep: true, // 적응형 시간 간격
        },
        interaction: {
            hover: true,
            tooltipDelay: 120,
            dragNodes: true,  // 노드 드래그 가능
            dragView: true,   // 뷰 드래그 가능
            selectConnectedEdges: false, // 노드 선택 시 연결된 엣지 선택하지 않음
        },
        autoResize: true,
        height: '100%',
        width: '100%',
        // physics: {
        //     enabled: true,
        //     barnesHut: {
        //         gravitationalConstant: -2000, // 최적화: 반발력 조정
        //         centralGravity: 0.3, // 중앙 중력 완전 제거
        //         springLength: 12000, // 최적화: 스프링 길이 단축
        //         springConstant: 0.0008, // 최적화: 적절한 스프링 상수
        //         damping: 0.80, // 최적화: 강한 감쇠로 빠른 안정화
        //         avoidOverlap: 5 // 최적화: 겹침 방지 최소화
        //     },
        //     stabilization: { 
        //         iterations: 1000,  // 최적화: 안정화 반복 최소화
        //         enabled: true,
        //         updateInterval: 100, // 최적화: 업데이트 간격 증가
        //         fit: true // 최적화: 자동 피팅 활성화
        //     },
        //     adaptiveTimestep: true,
        //     timestep: 0.5, // 최적화: 시간 간격 조정
        //     maxVelocity: 0.1 // 최적화: 최대 속도 제한
        // },
        // interaction: {
        //     hover: true,
        //     tooltipDelay: 120,
        // },
        // autoResize: true,
        // height: '100%',
        // width: '100%',
    };

    // 기존 네트워크 제거
    container.innerHTML = '';
    container.style.display = 'block';
    
    // 모든 노드에 기본 스타일 적용 및 VALUE 그룹 소속 수에 따른 글씨 크기 조정
    nodes.forEach(n => {
        // 해당 노드가 몇 개의 VALUE 그룹에 속하는지 계산
        let valueGroupCount = 0;
        valueKeys.forEach(key => {
            if (valueCourseIds[key].includes(n.id)) {
                valueGroupCount++;
            }
        });
        
        // VALUE 그룹 소속 수에 따라 글씨 크기와 테두리 두께를 함께 조정
        const baseFontSize = 13;
        const fontSizeStep = 3; // 그룹 하나당 2px 증가
        const adjustedFontSize = baseFontSize + valueGroupCount * fontSizeStep;

        // 테두리 두께도 그룹 수에 따라 증가 (기본 2 + 그룹당 1)
        const baseBorderWidth = 1;
        const adjustedBorderWidth = baseBorderWidth + valueGroupCount;

        // font 속성 설정 (단순화)
        n.font = {
            size: adjustedFontSize,
            color: '#495057',
            face: 'Noto Sans KR, Arial, sans-serif',
            strokeWidth: 1,
            strokeColor: '#495057'
        };
        n.borderWidth = adjustedBorderWidth;
        n.shapeProperties = {
            borderRadius: 12
        };
        n.margin = {
            top: 2,
            right: 6,
            bottom: 2,
            left: 6
        };
        
        // 모든 노드를 박스 모양으로 유지하여 교과목 이름이 잘 보이도록
        n.shape = 'box';
        
        // 교과목 이름 표시 보장
        if (!n.label && n.title) {
            n.label = n.title;
        }
        
        // 박스 크기: VALUE 그룹 수에 따라 조정
        const sizeMultiplier = 1 + (valueGroupCount * 0.1); // 10%씩 증가
        n.widthConstraint = { 
            minimum: Math.round(80 * sizeMultiplier), 
            maximum: Math.round(180 * sizeMultiplier)
        };
        n.heightConstraint = { 
            minimum: Math.round(30 * sizeMultiplier), 
            maximum: Math.round(50 * sizeMultiplier) 
        };
        
        // 모서리 처리: 교과목 블럭 스타일 (12px radius)
        n.shapeProperties = {
            borderRadius: 12 // 교과목 블럭과 동일한 둥근 모서리
        };
        
        // 여백: 교과목 블럭과 유사한 패딩 효과
        n.margin = {
            top: 2,
            right: 6,
            bottom: 2,
            left: 6
        };
    });

    // 네트워크 노드 생성 완료

    // 🛡️ 노드/엣지 데이터 유효성 검증 및 정리
    const validNodes = nodes.filter(node => {
        if (!node || !node.id) return false;
        
        // 노드 데이터의 모든 속성을 안전하게 검증
        const safeNode = { ...node };
        
        // color 속성 검증
        if (safeNode.color && typeof safeNode.color === 'object') {
            const safeColor = {};
            if (safeNode.color.background !== undefined) safeColor.background = safeNode.color.background;
            if (safeNode.color.border !== undefined) safeColor.border = safeNode.color.border;
            if (safeNode.color.highlight && typeof safeNode.color.highlight === 'object') {
                safeColor.highlight = {};
                if (safeNode.color.highlight.background !== undefined) safeColor.highlight.background = safeNode.color.highlight.background;
                if (safeNode.color.highlight.border !== undefined) safeColor.highlight.border = safeNode.color.highlight.border;
            }
            safeNode.color = safeColor;
        }
        
        // font 속성 검증
        if (safeNode.font && typeof safeNode.font === 'object') {
            const safeFont = {};
            if (safeNode.font.color !== undefined) safeFont.color = safeNode.font.color;
            if (safeNode.font.size !== undefined) safeFont.size = safeNode.font.size;
            if (safeNode.font.face !== undefined) safeFont.face = safeNode.font.face;
            if (safeNode.font.background !== undefined) safeFont.background = safeNode.font.background;
            if (safeNode.font.strokeWidth !== undefined) safeFont.strokeWidth = safeNode.font.strokeWidth;
            if (safeNode.font.strokeColor !== undefined) safeFont.strokeColor = safeNode.font.strokeColor;
            safeNode.font = safeFont;
        }
        
        // 기타 속성들 검증
        if (safeNode.opacity !== undefined && (typeof safeNode.opacity !== 'number' || safeNode.opacity < 0 || safeNode.opacity > 1)) {
            safeNode.opacity = 1;
        }
        if (safeNode.borderWidth !== undefined && (typeof safeNode.borderWidth !== 'number' || safeNode.borderWidth < 0)) {
            safeNode.borderWidth = 2;
        }
        
        Object.assign(node, safeNode);
        return true;
    });
    
    const validEdges = edges.filter(edge => {
        if (!edge || !edge.from || !edge.to) return false;
        
        // 특정 손상된 edge ID 제거
        if (edge.id === 'b32b3453-2317-430d-9775-ce82c08eaed0') {
            return false;
        }
        
        // 엣지 데이터의 모든 속성을 안전하게 검증
        const safeEdge = { ...edge };
        
        // color 속성 검증
        if (safeEdge.color && typeof safeEdge.color === 'object') {
            const safeColor = {};
            if (safeEdge.color.color !== undefined) safeColor.color = safeEdge.color.color;
            if (safeEdge.color.highlight !== undefined) safeColor.highlight = safeEdge.color.highlight;
            if (safeEdge.color.hover !== undefined) safeColor.hover = safeEdge.color.hover;
            safeEdge.color = safeColor;
        }
        
        // 기타 속성들 검증
        if (safeEdge.width !== undefined && (typeof safeEdge.width !== 'number' || safeEdge.width < 0)) {
            safeEdge.width = 1;
        }
        if (safeEdge.opacity !== undefined && (typeof safeEdge.opacity !== 'number' || safeEdge.opacity < 0 || safeEdge.opacity > 1)) {
            safeEdge.opacity = 1;
        }
        
        Object.assign(edge, safeEdge);
        return true;
    });
    
    // 데이터 검증 완료
    
    // 🛡️ 안전한 vis-network 인스턴스 생성 (폰트 속성 자동 검증)
    const safeNodeDataSet = window.createSafeVisNetworkDataSet(validNodes);
    // 🔧 엣지는 일반 DataSet 사용 (SpringSolver 호환성 유지)
    const edgeDataSet = new vis.DataSet(validEdges);
    const network = new vis.Network(container, { nodes: safeNodeDataSet, edges: edgeDataSet }, options);
    
    // 🔧 네트워크 생성 후 안정화 및 검증
    setTimeout(() => {
        try {
            // 물리 엔진 데이터 검증
            if (network && network.body && network.body.data && network.body.data.nodes) {
                const nodeCount = network.body.data.nodes.length;
                const edgeCount = network.body.data.edges.length;
                // 네트워크 안정화 완료
                
                // 🛡️ 네트워크 내부 상태 추가 검증
                if (network.body && network.body.nodes) {
                    const nodeIds = Object.keys(network.body.nodes);
                    // 네트워크 내부 노드 초기화 완료
                }
            }
            
            // 초기화 시점 font 검증 (한 번만 수행)
            if (window.validateAndFixNetworkFonts) {
                window.validateAndFixNetworkFonts(network);
            }
            
            // 🛡️ 물리 엔진 안정화
            if (network && network.physics) {
                network.setOptions({
                    physics: {
                        enabled: true,
                        stabilization: {
                            enabled: true,
                            iterations: 100,
                            updateInterval: 25
                        }
                    }
                });
            }
        } catch (error) {
        }
    }, 100);
    
    // 주기적 font 검증 제거 - 초기화 시점에만 수행
    
    // 🚨 오류 복구 시스템 활성화
    window.setupNetworkErrorRecovery(network);
    
    // 그룹 경계 반발력 시스템
    let boundaryForces = new Map(); // nodeId -> {x, y} force vectors
    let repulsionSystemActive = true; // 반발력 시스템 활성화로 변경
    let repulsionInterval = null;
    let stabilityCheckCount = 0; // 안정화 체크 카운터
    let lastNodePositions = new Map(); // 이전 노드 위치 저장
    const stabilityThreshold = 0.5; // 안정화 임계값 (픽셀 단위)
    
    // Directional force system for value groups
    let directionalForceInterval = null;
    let directionalForceActive = true;
    const directionalForceMagnitude = 8.0; // 더 강한 힘으로 증가
     
    // Start directional force system
    function startDirectionalForceSystem() {
        if (directionalForceInterval) clearInterval(directionalForceInterval);
        directionalForceInterval = setInterval(applyDirectionalForces, 30); // 30ms마다 실행 (33fps) - 더 빠른 반응
        directionalForceActive = true;
    }
    
    // Apply directional forces to nodes based on their value group
    function applyDirectionalForces() {
        if (!directionalForceActive) return;
        
        // 최적화: 불필요한 시뮬레이션 호출 제거
        // network.startSimulation();
        
        const nodeIds = nodes.map(n => n.id);
        const positions = network.getPositions(nodeIds);
        
        // 물리 엔진의 body에 직접 힘을 적용
        nodes.forEach(node => {
            if (node.group && positions[node.id]) {
                const body = network.body.nodes[node.id];
                if (!body || !body.options.physics) return;
                
                let forceX = 0;
                let forceY = 0;
                
                if (node.group === 'value1') {
                    // Apply leftward force
                    forceX = -directionalForceMagnitude;
                } else if (node.group === 'value2') {
                    // Apply rightward force
                    forceX = directionalForceMagnitude;
                } else if (node.group === 'value3') {
                    // Apply upward force
                    forceY = -directionalForceMagnitude;
                }
                
                // 물리 힘 적용 비활성화
                // if (forceX !== 0 || forceY !== 0) {
                //     // 물리 엔진 body에 직접 힘 적용
                //     body.vx += forceX * 0.01; // 속도에 힘을 적용
                //     body.vy += forceY * 0.01;
                // }
            }
        });
        
        // 디버깅용 로그 (첫 실행시에만)
        if (directionalForceInterval && !window.directionalForceLogged) {
            window.directionalForceLogged = true;
        }
    }
    
    // Stop directional force system
    function stopDirectionalForceSystem() {
        if (directionalForceInterval) {
            clearInterval(directionalForceInterval);
            directionalForceInterval = null;
        }
        directionalForceActive = false;
    }
    
    // 🌟 스플라인 클릭 시 물리 효과 트리거 함수
    function triggerSplinePhysicsEffect(groupKey, clickPosition) {
        if (window.physicsEffects) {
            window.physicsEffects.triggerExplosion(groupKey, clickPosition);
        }
    }
    
    // 그룹 중심점 계산 헬퍼 함수
    function calculateGroupCenter(nodeIds) {
        let sumX = 0, sumY = 0;
        let validNodes = 0;
        
        nodeIds.forEach(nodeId => {
            let pos;
            try {
                pos = network.getPosition(nodeId);
            } catch (e) {
                // 노드가 존재하지 않는 경우 무시
                return;
            }
            if (pos) {
                sumX += pos.x;
                sumY += pos.y;
                validNodes++;
            }
        });
        
        return validNodes > 0 ? 
            { x: sumX / validNodes, y: sumY / validNodes } : 
            { x: 0, y: 0 };
    }
    
    // 🔧 전체 네트워크 중심점 계산 및 고정 시스템
    let globalNetworkCenter = null; // 전체 네트워크의 고정 중심점
    let networkCenterStabilized = false; // 중심점 안정화 여부
    
    // 전체 네트워크의 중심점 계산
    function calculateGlobalNetworkCenter() {
        const allPositions = network.getPositions();
        let sumX = 0, sumY = 0, validNodes = 0;
        
        Object.values(allPositions).forEach(pos => {
            if (pos && typeof pos.x === 'number' && typeof pos.y === 'number') {
                sumX += pos.x;
                sumY += pos.y;
                validNodes++;
            }
        });
        
        return validNodes > 0 ? 
            { x: sumX / validNodes, y: sumY / validNodes } : 
            { x: 0, y: 0 };
    }
    
    // 전체 네트워크 중심점 유지 시스템 (비활성화)
    function maintainGlobalNetworkCenter() {
        // 중심점 자동 보정 기능 비활성화
        // 노드들의 왼쪽 위 이동 현상을 방지하기 위해 주석 처리
        return;
    }
    
    // 🌟 페이지 로딩시 자동으로 물리효과 시작하는 함수
    function triggerInitialPhysicsEffects() {
        
        // 모든 그룹에 대해 순차적으로 물리효과 적용
        valueKeys.forEach((groupKey, index) => {
            const groupNodeIds = valueCourseIds[groupKey];
            if (!groupNodeIds || groupNodeIds.length === 0) return;
            
            // 각 그룹마다 시간차를 두고 효과 적용 (0.5초씩 간격)
            setTimeout(() => {
                // 그룹 중심점을 클릭 위치로 사용
                const centerPos = calculateGroupCenter(groupNodeIds);
                
                // 약간의 랜덤 오프셋 추가하여 자연스러움 연출
                const clickPosition = {
                    x: centerPos.x + (Math.random() - 0.5) * 100,
                    y: centerPos.y + (Math.random() - 0.5) * 100
                };
                
                // 기존 물리효과 함수 호출 (강도는 조금 약하게)
                triggerSplinePhysicsEffectGentle(groupKey, clickPosition);
                
            }, index * 500); // 각 그룹마다 0.5초씩 지연
        });
    }
    
    // 🌟 부드러운 버전의 물리효과 (페이지 로딩시용)
    function triggerSplinePhysicsEffectGentle(groupKey, clickPosition) {
        if (window.physicsEffects) {
            // 새로운 물리 시스템을 사용하여 부드러운 폭발 효과
            window.physicsEffects.triggerExplosion(groupKey, clickPosition);
        }
    }

    // 최적화: 방향성 힘 시스템 비활성화 (성능 향상)
    // startDirectionalForceSystem();
    
    // 동적 제어점 시스템
    let dynamicControlPoints = new Map(); // groupKey -> [{x, y, vx, vy, originalX, originalY}]
    let controlPointForces = new Map(); // controlPointId -> {x, y} force vectors
    
    // 반발력 시스템을 즉시 시작 (네트워크 안정화와 무관하게) - 활성화됨
    
    // 스플라인 데이터가 없는 경우를 대비한 테스트 데이터 생성
    setTimeout(() => {
        if (!commonValuesBlobData.value1 || commonValuesBlobData.value1.length === 0) {
            // 각 그룹 주변에 간단한 직사각형 스플라인 생성
            valueKeys.forEach((key, index) => {
                const centerX = 200 + (index * 300); // 그룹별로 300px씩 떨어뜨림
                const centerY = 200;
                const width = 150;
                const height = 150;
                
                commonValuesBlobData[key] = [
                    {x: centerX - width/2, y: centerY - height/2}, // 왼쪽 위
                    {x: centerX + width/2, y: centerY - height/2}, // 오른쪽 위
                    {x: centerX + width/2, y: centerY + height/2}, // 오른쪽 아래
                    {x: centerX - width/2, y: centerY + height/2}  // 왼쪽 아래
                ];
                // Test spline created
            });
        }
        // startRepulsionSystem(); // 반발력 시스템 비활성화 - 노드 이동 현상 방지
    }, 50); // 0.05초 후 즉시 시작 - 더 빠른 시작
    
    // 네트워크 안정화 완료 후에도 다시 한번 확인 - 활성화됨
    network.on('stabilizationIterationsDone', function() {
        // startRepulsionSystem(); // 반발력 시스템 비활성화
        
        // 🔧 네트워크 안정화 완료 후 전체 중심점 고정
        globalNetworkCenter = calculateGlobalNetworkCenter();
        networkCenterStabilized = true;
        
        // 🌟 페이지 로딩시 자동으로 물리효과 시작 (안정화 완료 후)
        setTimeout(() => {
            triggerInitialPhysicsEffects();
        }, 200);
    });
    
    // 최종 백업 - 1초 후 무조건 시작 - 활성화됨
    setTimeout(() => {
        // startRepulsionSystem(); // 반발력 시스템 비활성화
        
        // 🔧 백업용 중심점 고정 (안정화가 완료되지 않은 경우 대비)
        if (!networkCenterStabilized) {
            globalNetworkCenter = calculateGlobalNetworkCenter();
            networkCenterStabilized = true;
        }
        
        // 🌟 백업용 물리효과 시작 (비활성화)
        // triggerInitialPhysicsEffects();
    }, 1000);
    
    // 🌟 페이지 로딩시 자동으로 스플라인 물리효과 시작 (클릭 없이)
    // 자동 물리 효과 비활성화
    // setTimeout(() => {
    //     
    //     // 모든 그룹에 대해 순차적으로 물리효과 적용
    //     valueKeys.forEach((groupKey, index) => {
    //         const groupNodeIds = valueCourseIds[groupKey];
    //         if (!groupNodeIds || groupNodeIds.length === 0) return;
    //         
    //         // 각 그룹마다 시간차를 두고 효과 적용 (1초씩 간격)
    //         setTimeout(() => {
    //             // 그룹 중심점을 클릭 위치로 사용
    //             const centerPos = calculateGroupCenter(groupNodeIds);
    //             
    //             // 약간의 랜덤 오프셋 추가하여 자연스러움 연출
    //             const clickPosition = {
    //                 x: centerPos.x + (Math.random() - 0.5) * 80,
    //                 y: centerPos.y + (Math.random() - 0.5) * 80
    //             };
    //             
    //             // 기존 물리효과 함수 호출
    //             triggerSplinePhysicsEffect(groupKey, clickPosition);
    //             
    //         }, index * 1000); // 각 그룹마다 1초씩 지연
    //     });
    // }, 2000); // 2초 후 시작
    
    // 동적 제어점 초기화 및 업데이트 함수
    function updateDynamicControlPoints(groupKey, splineBoundary) {
        if (!splineBoundary || splineBoundary.length < 3) return;
        
        const controlPoints = [];
        const targetSpacing = 100; // 제어점 간격
        
        // 각 스플라인 선분을 따라 제어점 생성
        for (let i = 0; i < splineBoundary.length; i++) {
            const p1 = splineBoundary[i];
            const p2 = splineBoundary[(i + 1) % splineBoundary.length];
            
            const segmentLength = Math.sqrt(
                Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2)
            );
            
            const numControlPoints = Math.max(1, Math.floor(segmentLength / targetSpacing));
            
            for (let j = 0; j < numControlPoints; j++) {
                const t = j / numControlPoints;
                const x = p1.x + t * (p2.x - p1.x);
                const y = p1.y + t * (p2.y - p1.y);
                
                controlPoints.push({
                    x: x,
                    y: y,
                    vx: 0,
                    vy: 0,
                    originalX: x,
                    originalY: y,
                    segmentIndex: i,
                    t: t
                });
            }
        }
        
        dynamicControlPoints.set(groupKey, controlPoints);
    }
    // 그룹 스플라인 침입 방지 및 밀어내기 함수
    function calculateBoundaryRepulsion() {
        boundaryForces.clear();
        
        // 모든 노드에 대해 반발력 계산
        const allNodes = network.getPositions();
        let totalNodesProcessed = 0;
        let nodesWithForces = 0;
        
        Object.entries(allNodes).forEach(([nodeId, position]) => {
            if (!position || typeof position.x !== 'number' || typeof position.y !== 'number') return;
            
            // 드래그 중인 그룹의 노드는 반발력/인력 계산에서 제외
            let skipNodeForces = false;
            if (isDraggingGroup && draggedGroupKey) {
                const draggedGroupNodes = valueCourseIds[draggedGroupKey] || [];
                if (draggedGroupNodes.includes(nodeId)) {
                    skipNodeForces = true;
                }
            }
            
            totalNodesProcessed++;
            
            if (skipNodeForces) return; // 드래그 중인 노드는 힘 계산 건너뛰기
            
            // 1. 그룹 라벨과 노드 간의 스프링 반발력 계산 (더 넓은 범위)
            groupLabelPositions.forEach((labelPos, groupKey) => {
                const dx = position.x - labelPos.x;
                const dy = position.y - labelPos.y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                
                const maxRepulsionDistance = 200; // 반발력이 작용하는 최대 거리 (기존 120 → 200)
                
                if (distance > 0 && distance < maxRepulsionDistance) {
                    // 스프링 반발력 공식: F = k * (equilibrium_distance - current_distance)
                    const equilibriumDistance = 160; // 평형 거리 (증가)
                    const springConstant = 2.0; // 스프링 상수 (강화)
                    
                    // 라벨 크기를 고려한 추가 반발력
                    const labelWidth = labelPos.width || 100;
                    const labelHeight = labelPos.height || 30;
                    
                    // 라벨 중심으로부터의 거리에 따른 반발력 계산
                    let forceMultiplier = 1.0;
                    
                    // 라벨의 직사각형 영역 내부인지 확인
                    const insideRect = Math.abs(dx) < labelWidth/2 && Math.abs(dy) < labelHeight/2;
                    if (insideRect) {
                        forceMultiplier = 5.0; // 라벨 직사각형 내부에서는 5배 강한 반발력 (증가)
                    } else if (distance < equilibriumDistance) {
                        // 평형 거리보다 가까운 경우 거리에 반비례하는 강한 반발력
                        forceMultiplier = 3.0 + (equilibriumDistance - distance) / equilibriumDistance; // 기본값 증가
                    } else {
                        // 평형 거리보다 먼 경우에도 약간의 밀어내는 힘 유지
                        forceMultiplier = 0.3; // 0.1에서 0.3으로 증가
                    }
                    
                    // 스프링 반발력 계산
                    const springForce = springConstant * (equilibriumDistance - distance) * forceMultiplier;
                    
                    // 거리 기반 감쇠 (너무 멀리서는 약한 힘)
                    const dampingFactor = Math.max(0.1, (maxRepulsionDistance - distance) / maxRepulsionDistance);
                    const finalForce = springForce * dampingFactor;
                    
                    // 정규화된 방향 벡터
                    const normalizedX = dx / distance;
                    const normalizedY = dy / distance;
                    
                    if (!boundaryForces.has(nodeId)) {
                        boundaryForces.set(nodeId, { x: 0, y: 0 });
                    }
                    const currentForce = boundaryForces.get(nodeId);
                    currentForce.x += normalizedX * finalForce;
                    currentForce.y += normalizedY * finalForce;
                }
            });
            
            // 2. 동적 제어점과 노드 사이의 양방향 반발력
            valueKeys.forEach(groupKey => {
                const groupBoundary = commonValuesBlobData[groupKey];
                if (!groupBoundary || groupBoundary.length < 3) return;
                
                // 제어점이 없으면 초기화
                if (!dynamicControlPoints.has(groupKey)) {
                    updateDynamicControlPoints(groupKey, groupBoundary);
                }
                
                const controlPoints = dynamicControlPoints.get(groupKey);
                const groupNodeIds = valueCourseIds[groupKey] || [];
                const isGroupMember = groupNodeIds.includes(nodeId);
                
                // 그룹 외부 노드만 제어점과 상호작용
                if (!isGroupMember && controlPoints) {
                    controlPoints.forEach((controlPoint, cpIndex) => {
                        const dx = position.x - controlPoint.x;
                        const dy = position.y - controlPoint.y;
                        const distance = Math.sqrt(dx * dx + dy * dy);
                        
                        if (distance > 0 && distance < 150) { // 상호작용 범위
                            // 반발력 계산
                            let forceStrength = 0;
                            if (distance < 50) {
                                forceStrength = 800 / Math.pow(distance + 1, 1.5);
                            } else if (distance < 100) {
                                forceStrength = 400 / Math.pow(distance + 5, 1.8);
                            } else {
                                forceStrength = 200 / Math.pow(distance + 10, 2);
                            }
                            
                            const normalizedX = dx / distance;
                            const normalizedY = dy / distance;
                            
                            // 노드에 가해지는 힘
                            if (!boundaryForces.has(nodeId)) {
                                boundaryForces.set(nodeId, { x: 0, y: 0 });
                            }
                            const nodeForce = boundaryForces.get(nodeId);
                            nodeForce.x += normalizedX * forceStrength;
                            nodeForce.y += normalizedY * forceStrength;
                            
                            // 제어점에 가해지는 반대 방향 힘
                            const cpId = `${groupKey}_${cpIndex}`;
                            if (!controlPointForces.has(cpId)) {
                                controlPointForces.set(cpId, { x: 0, y: 0 });
                            }
                            const cpForce = controlPointForces.get(cpId);
                            cpForce.x -= normalizedX * forceStrength * 0.5; // 제어점은 더 적게 움직임
                            cpForce.y -= normalizedY * forceStrength * 0.5;
                        }
                    });
                }
            });
            
            // 3. 침입 노드 감지 및 강제 추출 시스템
            let isIntruder = false;
            valueKeys.forEach(groupKey => {
                const groupBoundary = commonValuesBlobData[groupKey];
                if (!groupBoundary || groupBoundary.length < 3) return;
                
                const groupNodeIds = valueCourseIds[groupKey] || [];
                const isGroupMember = groupNodeIds.includes(nodeId);
                
                // 그룹에 속하지 않는 노드가 스플라인 내부에 있는지 검사
                if (!isGroupMember) {
                    const isInsideSpline = isPointInPolygon(position, groupBoundary);
                    
                    // 침입 노드 발견! 점진적 추출
                    if (isInsideSpline) {
                        isIntruder = true;
                        
                        // 가장 가까운 스플라인 경계점 찾기
                        let closestBoundaryPoint = null;
                        let minDistanceToBoundary = Infinity;
                        
                        // 스플라인의 각 선분에서 가장 가까운 점 찾기
                        for (let i = 0; i < groupBoundary.length; i++) {
                            const p1 = groupBoundary[i];
                            const p2 = groupBoundary[(i + 1) % groupBoundary.length];
                            
                            // 선분에서 노드까지의 가장 가까운 점 계산
                            const lineVec = { x: p2.x - p1.x, y: p2.y - p1.y };
                            const nodeVec = { x: position.x - p1.x, y: position.y - p1.y };
                            const lineLength = Math.sqrt(lineVec.x * lineVec.x + lineVec.y * lineVec.y);
                            
                            if (lineLength > 0) {
                                const t = Math.max(0, Math.min(1, (nodeVec.x * lineVec.x + nodeVec.y * lineVec.y) / (lineLength * lineLength)));
                                const closestPoint = {
                                    x: p1.x + t * lineVec.x,
                                    y: p1.y + t * lineVec.y
                                };
                                
                                const distToPoint = Math.sqrt(
                                    Math.pow(position.x - closestPoint.x, 2) + 
                                    Math.pow(position.y - closestPoint.y, 2)
                                );
                                
                                if (distToPoint < minDistanceToBoundary) {
                                    minDistanceToBoundary = distToPoint;
                                    closestBoundaryPoint = closestPoint;
                                }
                            }
                        }
                        
                        // 경계점 방향으로 부드러운 추출력 적용
                        if (closestBoundaryPoint) {
                            // 노드에서 경계점으로의 방향
                            const dx = closestBoundaryPoint.x - position.x;
                            const dy = closestBoundaryPoint.y - position.y;
                            const distance = Math.sqrt(dx * dx + dy * dy) || 1;
                            
                            // 정규화된 방향 벡터
                            const dirX = dx / distance;
                            const dirY = dy / distance;
                            
                            // 거리에 따라 점진적으로 증가하는 추출력
                            // 중심에서 멀수록 약하게, 경계 가까이서는 더 강하게
                            const baseForce = 200; // 기본 추출력 (훨씬 부드럽게)
                            const distanceFactor = Math.min(1.0, minDistanceToBoundary / 100); // 거리에 따른 계수
                            const expulsionForce = baseForce + (1 - distanceFactor) * 300; // 최대 500
                            
                            if (!boundaryForces.has(nodeId)) {
                                boundaryForces.set(nodeId, { x: 0, y: 0 });
                            }
                            const currentForce = boundaryForces.get(nodeId);
                            // 기존 힘에 추가하되, 추출력을 우선시
                            currentForce.x = currentForce.x * 0.2 + dirX * expulsionForce * 0.8;
                            currentForce.y = currentForce.y * 0.2 + dirY * expulsionForce * 0.8;
                        }
                        
                        // 안정화 약간만 해제
                        stabilityCheckCount = Math.max(0, stabilityCheckCount - 1);
                    }
                    // 침입하지 않은 외부 노드에 대한 일반 반발력
                    else {
                        const distanceToSpline = getDistanceToSpline(position, groupBoundary);
                        const maxRepulsionDistance = 200;
                        
                        if (distanceToSpline < maxRepulsionDistance) {
                            // 스플라인 밖에 있는 노드가 가까이 오면 조절점에서의 강한 반발력 적용
                            
                            let forceMultiplier = 1.0;
                            let baseForceStrength = 800;
                            
                            if (distanceToSpline < 20) {
                                forceMultiplier = 15.0;
                                baseForceStrength = 1500;
                            } else if (distanceToSpline < 40) {
                                forceMultiplier = 10.0;
                                baseForceStrength = 1000;
                            } else if (distanceToSpline < 60) {
                                forceMultiplier = 7.0;
                                baseForceStrength = 700;
                            } else if (distanceToSpline < 100) {
                                forceMultiplier = 4.0;
                                baseForceStrength = 400;
                            } else {
                                forceMultiplier = 2.0;
                                baseForceStrength = 250;
                            }
                            
                            const distanceDecay = Math.pow((maxRepulsionDistance - distanceToSpline) / maxRepulsionDistance, 2);
                            const finalForceStrength = baseForceStrength * forceMultiplier * distanceDecay;
                            
                            const repulsionForce = calculateSplineRepulsion(position, groupBoundary, finalForceStrength);
                            
                            if (!boundaryForces.has(nodeId)) {
                                boundaryForces.set(nodeId, { x: 0, y: 0 });
                            }
                            const currentForce = boundaryForces.get(nodeId);
                            currentForce.x += repulsionForce.x;
                            currentForce.y += repulsionForce.y;
                            
                            if (distanceToSpline < 40) {
                                stabilityCheckCount = 0;
                            }
                        }
                    }
                }
            });
            
            // 3. 그룹 내 노드들 간의 인력 (같은 그룹끼리 모이도록) - 침입자는 제외
            if (!isIntruder) {
                valueKeys.forEach(groupKey => {
                    const groupNodeIds = valueCourseIds[groupKey] || [];
                    const isGroupMember = groupNodeIds.includes(nodeId);
                    
                    if (isGroupMember && groupNodeIds.length > 1) {
                    // 1. 그룹 중심점으로의 인력
                    const groupPositions = groupNodeIds.map(id => {
                        try {
                            return network.getPosition(id);
                        } catch (e) {
                            // 노드가 존재하지 않는 경우 무시
                            return null;
                        }
                    }).filter(pos => pos);
                    if (groupPositions.length > 0) {
                        const centerX = groupPositions.reduce((sum, pos) => sum + pos.x, 0) / groupPositions.length;
                        const centerY = groupPositions.reduce((sum, pos) => sum + pos.y, 0) / groupPositions.length;
                        
                        // 중심점으로의 인력 계산
                        const dx = centerX - position.x;
                        const dy = centerY - position.y;
                        const distanceToCenter = Math.sqrt(dx * dx + dy * dy);
                        
                        if (distanceToCenter > 20) { // 더 먼 거리에서만 작동 (10 → 20)
                            const attractionStrength = Math.min(15, distanceToCenter * 0.1); // 인력 대폭 약화 (80→15, 0.5→0.1)
                            const normalizedX = dx / distanceToCenter;
                            const normalizedY = dy / distanceToCenter;
                            
                            if (!boundaryForces.has(nodeId)) {
                                boundaryForces.set(nodeId, { x: 0, y: 0 });
                            }
                            const currentForce = boundaryForces.get(nodeId);
                            currentForce.x += normalizedX * attractionStrength * 0.3; // 추가로 30%로 약화
                            currentForce.y += normalizedY * attractionStrength * 0.3;
                            
                        }
                    }
                    
                    // 2. 그룹 내 노드들 간의 상호 인력 (스프링 연결)
                    groupNodeIds.forEach(otherNodeId => {
                        if (otherNodeId !== nodeId) {
                            let otherPos;
                            try {
                                otherPos = network.getPosition(otherNodeId);
                            } catch (e) {
                                // 노드가 존재하지 않는 경우 무시
                                return;
                            }
                            if (otherPos) {
                                const dx = otherPos.x - position.x;
                                const dy = otherPos.y - position.y;
                                const distance = Math.sqrt(dx * dx + dy * dy);
                                
                                if (distance > 30 && distance < 120) { // 더 제한적인 거리에서만 인력 작용 (20→30, 200→120)
                                    const springForce = Math.min(15, distance * 0.08); // 스프링 인력 강화
                                    const normalizedX = dx / distance;
                                    const normalizedY = dy / distance;
                                    
                                    if (!boundaryForces.has(nodeId)) {
                                        boundaryForces.set(nodeId, { x: 0, y: 0 });
                                    }
                                    const currentForce = boundaryForces.get(nodeId);
                                                            currentForce.x += normalizedX * springForce * 0.4; // 강화된 스프링 인력
                        currentForce.y += normalizedY * springForce * 0.4;
                                }
                            }
                        }
                        });
                    }
                });
            }
            
            // 이 노드에 반발력이 적용되었는지 체크
            if (boundaryForces.has(nodeId)) {
                nodesWithForces++;
            }
        });
        
        // 계산 결과 완료
    }
    
    // 스플라인 조절점으로부터의 반발력 계산 (외부 노드만 해당)
    function calculateSplineRepulsion(nodePosition, splineBoundary, force) {
        let totalForceX = 0;
        let totalForceY = 0;
        
        // 100px 간격으로 스플라인 위에 제어점 생성
        const controlPoints = [];
        const targetSpacing = 100; // 제어점 간격
        
        // 각 스플라인 선분을 따라 제어점 생성
        for (let i = 0; i < splineBoundary.length; i++) {
            const p1 = splineBoundary[i];
            const p2 = splineBoundary[(i + 1) % splineBoundary.length];
            
            // 선분의 길이 계산
            const segmentLength = Math.sqrt(
                Math.pow(p2.x - p1.x, 2) + Math.pow(p2.y - p1.y, 2)
            );
            
            // 이 선분에 필요한 제어점 개수
            const numControlPoints = Math.max(1, Math.floor(segmentLength / targetSpacing));
            
            // 선분을 따라 균등하게 제어점 배치
            for (let j = 0; j < numControlPoints; j++) {
                const t = j / numControlPoints;
                controlPoints.push({
                    x: p1.x + t * (p2.x - p1.x),
                    y: p1.y + t * (p2.y - p1.y)
                });
            }
        }
        
        // 각 제어점에서 노드로의 반발력 계산
        controlPoints.forEach(controlPoint => {
            const dx = nodePosition.x - controlPoint.x;
            const dy = nodePosition.y - controlPoint.y;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            if (distance > 0 && distance < 150) { // 각 제어점의 영향 범위
                // 거리에 반비례하는 반발력
                const forceStrength = force / Math.pow(distance + 10, 2); // 부드러운 감쇠
                const normalizedX = dx / distance;
                const normalizedY = dy / distance;
                
                // 각 제어점에서의 반발력 누적
                totalForceX += normalizedX * forceStrength;
                totalForceY += normalizedY * forceStrength;
            }
        });
        
        return { x: totalForceX, y: totalForceY };
    }
    
    // 노드에서 스플라인까지의 최단 거리 계산
    function getDistanceToSpline(nodePosition, splineBoundary) {
        let minDistance = Infinity;
        
        for (let i = 0; i < splineBoundary.length; i++) {
            const point = splineBoundary[i];
            const distance = Math.sqrt(
                Math.pow(nodePosition.x - point.x, 2) + 
                Math.pow(nodePosition.y - point.y, 2)
            );
            minDistance = Math.min(minDistance, distance);
        }
        
        return minDistance;
    }
    
    // 노드 위치 안정화 상태 체크 함수
    function checkStability() {
        const currentPositions = network.getPositions();
        let isStable = true;
        let maxMovement = 0;
        let hasSplineIntruders = false;
        
        Object.entries(currentPositions).forEach(([nodeId, position]) => {
            // 기본 이동 거리 체크
            if (lastNodePositions.has(nodeId)) {
                const lastPos = lastNodePositions.get(nodeId);
                const movement = Math.sqrt(
                    Math.pow(position.x - lastPos.x, 2) + 
                    Math.pow(position.y - lastPos.y, 2)
                );
                maxMovement = Math.max(maxMovement, movement);
                
                if (movement > stabilityThreshold) {
                    isStable = false;
                }
            }
            
            // 스플라인 침입자 체크
            valueKeys.forEach(groupKey => {
                const groupBoundary = commonValuesBlobData[groupKey];
                const groupNodeIds = valueCourseIds[groupKey] || [];
                if (!groupNodeIds.includes(nodeId) && groupBoundary) {
                    const isInsideSpline = isPointInPolygon(position, groupBoundary);
                    const distanceToSpline = getDistanceToSpline(position, groupBoundary);
                    
                    // 스플라인 내부 또는 너무 가까이 있는 외부 노드
                    if (isInsideSpline || distanceToSpline < 35) {
                        hasSplineIntruders = true;
                        isStable = false;
                    }
                }
            });
            
            lastNodePositions.set(nodeId, { x: position.x, y: position.y });
        });
        
        // 스플라인 침입자가 있으면 무조건 불안정
        if (hasSplineIntruders) {
            stabilityCheckCount = 0;
            isStable = false;
        } else if (isStable) {
            stabilityCheckCount++;
        } else {
            stabilityCheckCount = 0; // 불안정하면 카운터 리셋
        }
        
        // 8번 연속 안정화되고 침입자가 없어야 완전 안정화로 간주 (그룹 인력으로 인해 더 오래 안정화 필요)
        return { 
            isStable: stabilityCheckCount >= 8 && !hasSplineIntruders, 
            maxMovement, 
            checkCount: stabilityCheckCount, 
            hasIntruders: hasSplineIntruders 
        };
    }
    
    // 제어점에 힘을 적용하고 위치 업데이트
    function applyControlPointForces() {
        controlPointForces.forEach((force, cpId) => {
            const [groupKey, indexStr] = cpId.split('_');
            const index = parseInt(indexStr);
            const controlPoints = dynamicControlPoints.get(groupKey);
            
            if (controlPoints && controlPoints[index]) {
                const cp = controlPoints[index];
                
                // 속도 업데이트 (감쇠 적용)
                const damping = 0.8;
                cp.vx = (cp.vx + force.x * 0.1) * damping;
                cp.vy = (cp.vy + force.y * 0.1) * damping;
                
                // 위치 업데이트
                cp.x += cp.vx;
                cp.y += cp.vy;
                
                // 원래 위치로의 복원력 (스프링)
                const restoreForce = 0.05;
                const dx = cp.originalX - cp.x;
                const dy = cp.originalY - cp.y;
                cp.vx += dx * restoreForce;
                cp.vy += dy * restoreForce;
            }
        });
        
        // 힘 초기화
        controlPointForces.clear();
        
        // 변형된 제어점을 기반으로 스플라인 재계산
        valueKeys.forEach(groupKey => {
            const controlPoints = dynamicControlPoints.get(groupKey);
            if (controlPoints && controlPoints.length > 0) {
                // 제어점 위치를 기반으로 새로운 스플라인 생성
                const newBoundary = [];
                const originalBoundary = commonValuesBlobData[groupKey];
                
                if (originalBoundary && originalBoundary.length >= 3) {
                    // 각 원래 선분에 대해 변형된 제어점들의 평균 변위 계산
                    for (let i = 0; i < originalBoundary.length; i++) {
                        const p1 = originalBoundary[i];
                        let offsetX = 0, offsetY = 0, count = 0;
                        
                        // 이 선분에 속한 제어점들의 평균 변위 계산
                        controlPoints.forEach(cp => {
                            if (cp.segmentIndex === i) {
                                offsetX += cp.x - cp.originalX;
                                offsetY += cp.y - cp.originalY;
                                count++;
                            }
                        });
                        
                        if (count > 0) {
                            newBoundary.push({
                                x: p1.x + offsetX / count,
                                y: p1.y + offsetY / count
                            });
                        } else {
                            newBoundary.push({x: p1.x, y: p1.y});
                        }
                    }
                    
                    // 변형된 스플라인 저장
                    commonValuesBlobData[groupKey] = newBoundary;
                }
            }
        });
    }
    
    // 지속적 반발력 적용 함수
    function applyBoundaryRepulsion() {
        if (!repulsionSystemActive) return;
        
        calculateBoundaryRepulsion();
        applyControlPointForces();
        
        // 안정화 상태 체크
        const stabilityInfo = checkStability();
        
        if (boundaryForces.size > 0) {
            const nodesToUpdate = {};
            let hasSignificantForces = false;
            
            boundaryForces.forEach((force, nodeId) => {
                // 드래그 중인 그룹의 노드는 반발력 적용 제외
                let skipNode = false;
                if (isDraggingGroup && draggedGroupKey) {
                    const draggedGroupNodes = valueCourseIds[draggedGroupKey] || [];
                    if (draggedGroupNodes.includes(nodeId)) {
                        skipNode = true;
                    }
                }
                
                if (!skipNode && (Math.abs(force.x) > 0.1 || Math.abs(force.y) > 0.1)) { // 임계값 낮춤 (더 민감한 반응)
                    hasSignificantForces = true;
                    try {
                        let currentPos;
                        try {
                            currentPos = network.getPosition(nodeId);
                        } catch (e) {
                            // 노드가 존재하지 않는 경우 건너뛰기
                            return;
                        }
                        if (currentPos) {
                            // 안정화 정도와 노드 위치에 따라 dampening 조정
                            let dampening = 0.18;
                            
                            // 스플라인 침입 노드들에게는 더 강한 dampening 적용
                            let isSplineIntruder = false;
                            valueKeys.forEach(groupKey => {
                                const groupBoundary = commonValuesBlobData[groupKey];
                                const groupNodeIds = valueCourseIds[groupKey] || [];
                                if (!groupNodeIds.includes(nodeId) && groupBoundary && isPointInPolygon(currentPos, groupBoundary)) {
                                    isSplineIntruder = true;
                                }
                            });
                            
                            if (isSplineIntruder) {
                                dampening = 0.5; // 스플라인 침입자는 매우 강한 dampening (0.25 → 0.5)
                            } else if (stabilityInfo.maxMovement < 1.0) {
                                dampening *= 0.9; // 거의 안정화되면 부드럽게 (0.8 → 0.9)
                            }
                            
                            nodesToUpdate[nodeId] = {
                                x: currentPos.x + force.x * dampening,
                                y: currentPos.y + force.y * dampening
                            };
                        }
                    } catch (error) {
                        // 노드 위치 가져오기 실패 시 무시
                    }
                }
            });
            
            // 안정화되었지만 여전히 반발력이 있으면 계속 적용
            if (hasSignificantForces || !stabilityInfo.isStable) {
                stabilityCheckCount = 0; // 반발력이 계속 있으면 안정화 카운터 리셋
            }
            
            // 배치로 노드 위치 업데이트
            Object.entries(nodesToUpdate).forEach(([nodeId, pos]) => {
                try {
                    network.moveNode(nodeId, pos.x, pos.y);
                } catch (error) {
                    // 노드 이동 실패 시 무시
                }
            });
            
            // 업데이트된 노드들의 스플라인 경계 재계산
            if (Object.keys(nodesToUpdate).length > 0) {
                setTimeout(() => {
                    valueKeys.forEach(key => {
                        const groupNodeIds = valueCourseIds[key] || [];
                        const hasUpdatedNodes = groupNodeIds.some(nodeId => nodesToUpdate[nodeId]);
                        if (hasUpdatedNodes) {
                            updateGroupBoundary(key);
                        }
                    });
                }, 10);
            }
        } else if (stabilityInfo.isStable && stabilityInfo.checkCount >= 10) {
            // 완전히 안정화되었고 10번 이상 체크되었으면 주기를 늦춤 (성능 최적화)
            // 하지만 여전히 모니터링은 계속
        }
    }
    
    // 반발력 시스템 시작 - 노드와 그룹 제목 겹침 방지
    function startRepulsionSystem() {
        if (repulsionInterval) {
            clearInterval(repulsionInterval);
        }
        // 최적화: 반발력 시스템도 비활성화됨
        // repulsionInterval = setInterval(applyContinuousRepulsion, 16); // 60fps로 최적화
        
        // 물리 시뮬레이션을 완전히 비활성화하고 직접 제어
        network.setOptions({
            physics: {
                enabled: false, // 물리 시뮬레이션 비활성화
                stabilization: false
            }
        });
        
        // 직접 위치 업데이트를 위한 별도 인터벌
        const directUpdateInterval = setInterval(() => {
            const allNodes = network.body.data.nodes.get();
            let hasMovement = false;
            
            allNodes.forEach(node => {
                const networkNode = network.body.nodes[node.id];
                if (networkNode && (networkNode.vx || networkNode.vy)) {
                    // 속도가 있으면 위치 업데이트
                    networkNode.x += (networkNode.vx || 0) * 0.1;
                    networkNode.y += (networkNode.vy || 0) * 0.1;
                    
                    // 속도 감쇠
                    networkNode.vx *= 0.95;
                    networkNode.vy *= 0.95;
                    
                    hasMovement = true;
                }
            });
            
            // 움직임이 있으면 캔버스 다시 그리기
            if (hasMovement) {
                network.canvas.frame.canvas.style.display = 'none';
                network.canvas.frame.canvas.style.display = 'block';
            }
        }, 16); // 60fps
        
        // 인터벌 정리를 위해 저장
        if (window.directUpdateInterval) {
            clearInterval(window.directUpdateInterval);
        }
        window.directUpdateInterval = directUpdateInterval;
    }
    
    // 반발력 시스템 중지
    function stopRepulsionSystem() {
        if (repulsionInterval) {
            clearInterval(repulsionInterval);
            repulsionInterval = null;
        }
        
        // 직접 업데이트 인터벌도 정리
        if (window.directUpdateInterval) {
            clearInterval(window.directUpdateInterval);
            window.directUpdateInterval = null;
        }
        
        // 물리 시뮬레이션 다시 활성화
        network.setOptions({
            physics: {
                enabled: true,
                stabilization: false
            }
        });
    }

    // 제거된 침입 노드 추적 시스템
    let expelledNodes = new Set(); // 추방된 노드들 기록
    let nodeGroupExclusions = new Map(); // 노드별 제외된 그룹 목록

    // 스플라인 버텍스 포인트와 침입 노드 간 상호 반발력 적용 함수
    function applySplineVertexRepulsion(nodeId, nodePosition, groupKey, groupBoundary) {
        if (!groupBoundary || groupBoundary.length < 3) return 0;
        
        const splineVertexForce = 20; // 스플라인 버텍스 포인트의 반발력
        const vertexInfluenceRadius = 80; // 버텍스 포인트 영향 범위
        let totalVertexForce = 0;
        
        // 각 스플라인 버텍스 포인트와 침입 노드 간 반발력 계산
        groupBoundary.forEach(vertex => {
            const vertexX = vertex.x;
            const vertexY = vertex.y;
            
            // 버텍스 포인트와 노드 간 거리 계산
            const dx = nodePosition.x - vertexX;
            const dy = nodePosition.y - vertexY;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            // 영향 범위 내에 있는 경우만 반발력 적용
            if (distance < vertexInfluenceRadius && distance > 0) {
                const dirX = dx / distance;
                const dirY = dy / distance;
                
                // 거리에 반비례하는 반발력 (가까울수록 강함)
                const vertexForceMultiplier = Math.max(0.1, (vertexInfluenceRadius - distance) / vertexInfluenceRadius);
                const vertexRepulsionForce = splineVertexForce * vertexForceMultiplier * 0.008;
                
                // 노드에 반발력 적용
                const node = network.body.nodes[nodeId];
                if (node) {
                    node.vx = (node.vx || 0) + dirX * vertexRepulsionForce;
                    node.vy = (node.vy || 0) + dirY * vertexRepulsionForce;
                    totalVertexForce += vertexRepulsionForce;
                }
            }
        });
        
        return totalVertexForce;
    }
    // 지속적으로 부드럽게 노드들을 그룹 경계 밖으로 밀어내는 함수 (스플라인 버텍스 반발력 포함)
    function applyContinuousRepulsion() {
        // 스플라인 데이터가 없어도 기본 반발력은 작용하도록 수정
        // if (!commonValuesBlobData || Object.keys(commonValuesBlobData).length === 0) {
        //     return false; // 처리할 데이터가 없음
        // }

        // 그룹 드래그 중에는 침입 노드 검사 중단 (false positive 방지)
        if (isDraggingGroup) {
            return true; // 드래그 중이므로 검사 패스
        }

        const baseRepulsionForce = 80; // 기존 30 → 80으로 증가 (더 빠르게)
        const springK = 0.15; // 스프링 상수(강화)
        const minDistanceFromBoundary = 600; // 경계에서 더 가까운 거리
        const boundaryOffset = 150; // 경계 확장 오프셋 (줄임)
        const labelRepulsionForce = 300; // 그룹 제목 반발력 (강화)
        const labelRepulsionRadius = 300; // 그룹 제목 반발력 반경 (확대)
        const nodeRepulsionForce = 350; // 노드 간 반발력 (강화)
        const nodeRepulsionRadius = 250; // 노드 간 반발력 반경 (확대)
        let totalForceApplied = 0;
        let detectedIntruders = [];
        
        // 물리 엔진의 각 노드에 연속적으로 부드러운 힘 적용
        Object.keys(network.body.nodes).forEach(nodeId => {
            const node = network.body.nodes[nodeId];
            if (!node) return;
            
            const nodePosition = { x: node.x, y: node.y };
            
            // value 그룹별 방향성 힘 적용
            let directionalForce = 0.3; // 방향성 힘의 강도 (조정)
            let targetX = nodePosition.x;
            let targetY = nodePosition.y;
            
            // 노드가 속한 value 그룹 찾기
            let nodeValueGroup = null;
            for (const [valueKey, nodeIds] of Object.entries(valueCourseIds)) {
                if (nodeIds.includes(nodeId)) {
                    nodeValueGroup = valueKey;
                    break;
                }
            }
            

            
            // 노드 간 반발력 적용 (모든 다른 노드와의 거리 확인)
            Object.keys(network.body.nodes).forEach(otherNodeId => {
                if (nodeId === otherNodeId) return; // 자기 자신은 제외
                
                const otherNode = network.body.nodes[otherNodeId];
                if (!otherNode) return;
                
                const dx = nodePosition.x - otherNode.x;
                const dy = nodePosition.y - otherNode.y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                
                // 노드 간 반발력 반경 내에 있는 경우
                if (distance > 0 && distance < nodeRepulsionRadius) {
                    const dirX = dx / distance;
                    const dirY = dy / distance;
                    
                    // 거리에 반비례하는 반발력 (가까울수록 강함)
                    const forceMultiplier = Math.max(0.1, (nodeRepulsionRadius - distance) / nodeRepulsionRadius);
                    const repulsionForce = nodeRepulsionForce * forceMultiplier * 0.05; // 더 강화된 반발력
                    
                    // 노드에 반발력 적용
                    node.vx = (node.vx || 0) + dirX * repulsionForce;
                    node.vy = (node.vy || 0) + dirY * repulsionForce;
                    totalForceApplied += repulsionForce;
                }
            });
            
            // 그룹 제목과 노드 간의 반발력 적용
            groupLabelPositions.forEach((labelPos, groupKey) => {
                const dx = nodePosition.x - labelPos.x;
                const dy = nodePosition.y - labelPos.y;
                const distance = Math.sqrt(dx * dx + dy * dy);
                
                // 그룹 제목 반발력 반경 내에 있는 경우
                if (distance > 0 && distance < labelRepulsionRadius) {
                    const dirX = dx / distance;
                    const dirY = dy / distance;
                    
                    // 거리에 반비례하는 반발력 (가까울수록 강함)
                    const forceMultiplier = Math.max(0.1, (labelRepulsionRadius - distance) / labelRepulsionRadius);
                    const repulsionForce = labelRepulsionForce * forceMultiplier * 0.03; // 더 강화된 반발력
                    
                    // 노드에 반발력 적용
                    node.vx = (node.vx || 0) + dirX * repulsionForce;
                    node.vy = (node.vy || 0) + dirY * repulsionForce;
                    totalForceApplied += repulsionForce;
                }
            });
            
            // 각 그룹에 대해 확인 (스플라인 데이터가 있을 때만)
            if (commonValuesBlobData && Object.keys(commonValuesBlobData).length > 0) {
            valueKeys.forEach(groupKey => {
                const groupNodeIds = valueCourseIds[groupKey];
                const groupBoundary = commonValuesBlobData[groupKey];
                
                if (!groupBoundary || groupBoundary.length < 3) return;
                
                const nodeInThisGroup = groupNodeIds && groupNodeIds.includes(nodeId);
                const expandedBoundary = createExpandedBoundary(groupBoundary, boundaryOffset);
                const nodeInsideExpandedBoundary = isPointInPolygon(nodePosition, expandedBoundary);
                const nodeInsideOriginalBoundary = isPointInPolygon(nodePosition, groupBoundary);
                
                // 추방된 노드의 재진입 방지 (강력한 연속 힘)
                if (expelledNodes.has(nodeId)) {
                    const exclusions = nodeGroupExclusions.get(nodeId);
                    if (exclusions && exclusions.has(groupKey) && nodeInsideExpandedBoundary) {
                        // 중심점 계산
                        let centerX = 0, centerY = 0;
                        expandedBoundary.forEach(point => {
                            centerX += point.x;
                            centerY += point.y;
                        });
                        centerX /= expandedBoundary.length;
                        centerY /= expandedBoundary.length;
                        
                        const dx = nodePosition.x - centerX;
                        const dy = nodePosition.y - centerY;
                        const distance = Math.sqrt(dx * dx + dy * dy);
                        
                        if (distance > 0) {
                            const dirX = dx / distance;
                            const dirY = dy / distance;
                            // spring force: F = -k * x (x: 경계 중심~노드 거리)
                            const springForce = springK * distance + baseRepulsionForce * 0.4;
                            node.vx = (node.vx || 0) + dirX * springForce;
                            node.vy = (node.vy || 0) + dirY * springForce;
                            totalForceApplied += springForce;
                            // 스플라인 버텍스 포인트와의 추가 반발력
                            const vertexForce = applySplineVertexRepulsion(nodeId, nodePosition, groupKey, groupBoundary);
                            totalForceApplied += vertexForce;
                        }
                        return;
                    }
                }
                // 그룹에 속하지 않지만 경계 내부에 있는 노드 처리 (새로운 침입자)
                if (!nodeInThisGroup && nodeInsideOriginalBoundary) {
                    const exclusions = nodeGroupExclusions.get(nodeId);
                    const isExcluded = exclusions && exclusions.has(groupKey);
                    let belongsToAnyGroup = false;
                    valueKeys.forEach(checkGroupKey => {
                        const checkGroupNodeIds = valueCourseIds[checkGroupKey];
                        if (checkGroupNodeIds && checkGroupNodeIds.includes(nodeId)) {
                            belongsToAnyGroup = true;
                        }
                    });
                    if (!belongsToAnyGroup && !isExcluded) {
                        detectedIntruders.push(nodeId);
                        // 중심점 계산
                        let centerX = 0, centerY = 0;
                        expandedBoundary.forEach(point => {
                            centerX += point.x;
                            centerY += point.y;
                        });
                        centerX /= expandedBoundary.length;
                        centerY /= expandedBoundary.length;
                        const dx = nodePosition.x - centerX;
                        const dy = nodePosition.y - centerY;
                        const distance = Math.sqrt(dx * dx + dy * dy);
                        if (distance > 0) {
                            const dirX = dx / distance;
                            const dirY = dy / distance;
                            // spring force: F = -k * x (x: 경계 중심~노드 거리)
                            const springForce = springK * distance + baseRepulsionForce * 1.0;
                            node.vx = (node.vx || 0) + dirX * springForce;
                            node.vy = (node.vy || 0) + dirY * springForce;
                            totalForceApplied += springForce;
                            // 스플라인 버텍스 포인트와의 추가 반발력
                            const vertexForce = applySplineVertexRepulsion(nodeId, nodePosition, groupKey, groupBoundary);
                            totalForceApplied += vertexForce;
                        }
                    }
                }
                // 경계 밖으로 완전히 나간 노드를 추방 목록에 추가 (더 신중한 처리)
                if (!nodeInThisGroup && !nodeInsideOriginalBoundary && !nodeInsideExpandedBoundary) {
                    if (detectedIntruders.includes(nodeId)) {
                        setTimeout(() => {
                            let currentNodePosition;
                            try {
                                currentNodePosition = network.getPosition(nodeId);
                            } catch (e) {
                                // 노드가 존재하지 않는 경우 무시
                                return;
                            }
                            if (currentNodePosition && 
                                !isPointInPolygon(currentNodePosition, groupBoundary) &&
                                !isPointInPolygon(currentNodePosition, expandedBoundary)) {
                                if (!nodeGroupExclusions.has(nodeId)) {
                                    nodeGroupExclusions.set(nodeId, new Set());
                                }
                                nodeGroupExclusions.get(nodeId).add(groupKey);
                                expelledNodes.add(nodeId);
                            }
                        }, 800);
                    }
                }
            });
            } // 스플라인 데이터가 있을 때만 실행하는 if문 닫기
        });
        
        // // 시각적 표시 업데이트
        // const nodeUpdates = [];
        // nodes.forEach(node => {
        //     const isIntruder = detectedIntruders.includes(node.id);
        //     const isExpelled = expelledNodes.has(node.id);
            
        //     if (isIntruder) {
        //         // 현재 침입 중인 노드 - 빨간 테두리
        //         nodeUpdates.push({
        //             id: node.id,
        //             color: {
        //                 ...node.color,
        //                 border: '#00ff3cff', // 빨간 테두리 (침입 중)
        //                 highlight: {
        //                     border: '#FF0000',
        //                     background: '#FFEEEE'
        //                 }
        //             }
        //         });
        //     } else if (isExpelled) {
        //         // 추방된 노드 - 회색 테두리로 표시
        //         nodeUpdates.push({
        //             id: node.id,
        //             color: {
        //                 ...node.color,
        //                 border: '#888888', // 회색 테두리 (추방됨)
        //                 highlight: {
        //                     border: '#888888',
        //                     background: '#F5F5F5'
        //                 }
        //             }
        //         });
        //     } else if (node.color && (node.color.border === '#FF0000' || node.color.border === '#888888')) {
        //         // 이전에 특별한 테두리였던 노드 복원
        //         nodeUpdates.push({
        //             id: node.id,
        //             color: {
        //                 ...node.color,
        //                 border: node.originalBorder || '#1d1d1dff'
        //             }
        //         });
        //     }
        // });
        
        // nodeUpdates 변수가 정의되지 않았으므로 제거
        // if (nodeUpdates.length > 0) {
        //     try {
        //         network.body.data.nodes.update(nodeUpdates);
        //     } catch (error) {
        //     }
        // }
        
        // 힘이 적용되었다면 물리 시뮬레이션 활성화
        if (totalForceApplied > 0) {
            network.startSimulation();
        } else {
            // 모든 노드가 안정화되었는지 확인 (더 관대한 기준)
            const allNodes = network.body.data.nodes.get();
            let allStable = true;
            let totalSpeed = 0;
            
            allNodes.forEach(node => {
                const speed = Math.sqrt((node.vx || 0) ** 2 + (node.vy || 0) ** 2);
                totalSpeed += speed;
                if (speed > 1.0) { // 속도 기준을 0.5에서 1.0으로 더 완화
                    allStable = false;
                }
            });
            
            // 평균 속도도 확인
            const avgSpeed = totalSpeed / allNodes.length;
            if (avgSpeed > 0.5) { // 평균 속도 기준을 0.2에서 0.5로 완화
                allStable = false;
            }
            
            // 시뮬레이션을 계속 실행하도록 유지 (stopSimulation 제거)
            // 모든 노드가 서로 200px 이상 떨어져 있는지 확인
            let allNodesFarEnough = true;
            
            for (let i = 0; i < allNodes.length; i++) {
                for (let j = i + 1; j < allNodes.length; j++) {
                    const node1 = allNodes[i];
                    const node2 = allNodes[j];
                    const dx = node1.x - node2.x;
                    const dy = node1.y - node2.y;
                    const distance = Math.sqrt(dx * dx + dy * dy);
                    
                    if (distance < 300) { // 300px 미만이면 아직 안정화되지 않음
                            allNodesFarEnough = false;
                            break;
                        }
                }
                if (!allNodesFarEnough) break;
            }
            
            // 추가로 그룹 제목과의 거리도 확인
            if (allNodesFarEnough) {
                allNodes.forEach(node => {
                    groupLabelPositions.forEach((labelPos, groupKey) => {
                        const dx = node.x - labelPos.x;
                        const dy = node.y - labelPos.y;
                        const distance = Math.sqrt(dx * dx + dy * dy);
                        if (distance < 300) { // 300px 미만이면 아직 안정화되지 않음
                            allNodesFarEnough = false;
                        }
                    });
                });
            }
            
                    // 조건을 만족하지 않으면 직접 노드 위치 업데이트
        if (!allNodesFarEnough) {
            // vis-network 물리 시뮬레이션 대신 직접 위치 업데이트
            allNodes.forEach(node => {
                const networkNode = network.body.nodes[node.id];
                if (networkNode) {
                    // 현재 속도에 따라 위치 업데이트
                    networkNode.x += (networkNode.vx || 0) * 0.1;
                    networkNode.y += (networkNode.vy || 0) * 0.1;
                    
                    // 속도 감쇠
                    networkNode.vx *= 0.95;
                    networkNode.vy *= 0.95;
                }
            });
            
            // 강제로 시뮬레이션 재시작
            network.startSimulation();
        }
        }
        
        return detectedIntruders.length === 0; // 모든 침입 노드가 제거되었는지 반환
    }

    // 경계 확장 함수 (오프셋 적용)
    function createExpandedBoundary(originalBoundary, offset) {
        if (!originalBoundary || originalBoundary.length < 3) {
            return originalBoundary;
        }

        // 폴리곤 중심점 계산
        let centerX = 0, centerY = 0;
        originalBoundary.forEach(point => {
            centerX += point.x;
            centerY += point.y;
        });
        centerX /= originalBoundary.length;
        centerY /= originalBoundary.length;

        // 각 점을 중심에서 바깥쪽으로 오프셋만큼 확장
        const expandedBoundary = originalBoundary.map(point => {
            const dx = point.x - centerX;
            const dy = point.y - centerY;
            const distance = Math.sqrt(dx * dx + dy * dy);
            
            if (distance === 0) {
                return { x: point.x, y: point.y };
            }
            
            // 정규화된 방향 벡터에 오프셋 적용
            const dirX = dx / distance;
            const dirY = dy / distance;
            
            return {
                x: point.x + dirX * offset,
                y: point.y + dirY * offset
            };
        });

        return expandedBoundary;
    }

    // 특정 그룹의 경계만 업데이트하는 함수
    function updateGroupBoundary(groupKey) {
        if (!groupKey || !valueCourseIds[groupKey]) return;
        
        const ids = valueCourseIds[groupKey];
        if (!ids.length) return;

        let outlinePoints = [];
        ids.forEach(id => {
            let position;
            try {
                position = network.getPosition(id);
            } catch (e) {
                // 노드가 존재하지 않는 경우 무시
                return;
            }
            if (position) {
                const points = getNodeOutlinePoints(network, id, 15);
                outlinePoints = outlinePoints.concat(points);
            }
        });

        if (outlinePoints.length < 3) return;

        let hull = convexHull(outlinePoints);
        // 스플라인 버텍스 포인트 개수 증가
        hull = increaseSplineVertices(hull);
        
        // 🌟 시각적 스플라인과 클릭 감지 경계를 분리
        // 시각적 스플라인: 더 부드럽게 처리
        let visualHull = [...hull];
        for (let i = 0; i < 3; i++) visualHull = smoothHull(visualHull);
        
        // 🎯 고정밀 클릭 감지 경계: 시각적 스플라인의 실제 곡선을 정밀하게 추적
        let clickBoundary = generatePreciseSplineBoundary(visualHull, 2); // 정밀한 경계 생성
        
        // 시각적 렌더링을 위한 데이터는 별도 저장
        if (!window.commonValuesVisualData) {
            window.commonValuesVisualData = {};
        }
        window.commonValuesVisualData[groupKey] = visualHull;
        
        // 클릭 감지용 경계 저장
        commonValuesBlobData[groupKey] = clickBoundary;
        
        // requestAnimationFrame을 사용하여 부드러운 렌더링
        requestAnimationFrame(() => {
            network.redraw();
        });
    }

    // 침입 노드 수 카운팅 함수
    function countInvasionNodes() {
        if (!commonValuesBlobData || Object.keys(commonValuesBlobData).length === 0) {
            return 0;
        }

        let invasionCount = 0;
        
        Object.keys(network.body.nodes).forEach(nodeId => {
            const node = network.body.nodes[nodeId];
            if (!node) return;
            
            const nodePosition = { x: node.x, y: node.y };
            
            valueKeys.forEach(groupKey => {
                const groupNodeIds = valueCourseIds[groupKey];
                const groupBoundary = commonValuesBlobData[groupKey];
                
                if (!groupBoundary || groupBoundary.length < 3) return;
                
                const nodeInThisGroup = groupNodeIds.includes(nodeId);
                const nodeInsideBoundary = isPointInPolygon(nodePosition, groupBoundary);
                
                // 이미 이 그룹에서 추방된 노드인지 확인
                const exclusions = nodeGroupExclusions.get(nodeId);
                const isExcluded = exclusions && exclusions.has(groupKey);
                
                if (!nodeInThisGroup && nodeInsideBoundary && !isExcluded) {
                    invasionCount++;
                }
            });
        });
        
        return invasionCount;
    }

    // 추방 기록 초기화 함수 (필요시 사용)
    function resetExpulsionHistory() {
        expelledNodes.clear();
        nodeGroupExclusions.clear();
    }

    // 특정 노드의 추방 기록 제거 (노드가 다른 그룹으로 이동했을 때)
    function clearNodeExpulsion(nodeId) {
        expelledNodes.delete(nodeId);
        nodeGroupExclusions.delete(nodeId);
    }

    // 그룹별 색상 (테두리용 진한 색상)
    const groupColors = {
        value1: '#1976d2', // 진한 파랑
        value2: '#d81b60', // 진한 핑크  
        value3: '#388e3c', // 진한 녹색
    };

    // 배경용 진한 색상
    const groupBgColors = {
        value1: 'rgba(33,150,243,0.15)',
        value2: 'rgba(233,30,99,0.15)', 
        value3: 'rgba(56,142,60,0.15)', // 녹색 배경
    };

    // blob 형태의 부드러운 커브 영역 그리기 함수
    function drawBlobCurve(ctx, points) {
        if (!points || points.length < 3) return;
        
        ctx.beginPath();
        
        // 첫 번째 점으로 이동
        ctx.moveTo(points[0].x, points[0].y);
        
        // blob 형태의 부드러운 곡선 그리기
        for (let i = 0; i < points.length; i++) {
            const current = points[i];
            const next = points[(i + 1) % points.length];
            const nextNext = points[(i + 2) % points.length];
            
            // 현재 점과 다음 점 사이의 중간점 계산
            const midX = (current.x + next.x) / 2;
            const midY = (current.y + next.y) / 2;
            
            // 제어점 계산 (blob 형태를 위한 부드러운 곡선)
            const controlX = midX + (next.y - current.y) * 0.3;
            const controlY = midY - (next.x - current.x) * 0.3;
            
            // 다음 중간점 계산
            const nextMidX = (next.x + nextNext.x) / 2;
            const nextMidY = (next.y + nextNext.y) / 2;
            
            // 부드러운 blob 곡선 그리기
            ctx.quadraticCurveTo(controlX, controlY, nextMidX, nextMidY);
        }
        
        // 닫힌 blob 형태 완성
        ctx.closePath();
    }

    // 컨벡스 헐 계산 함수(Andrew's monotone chain)
    function convexHull(points) {
        points = points.slice().sort((a, b) => a.x - b.x || a.y - b.y);
        const lower = [];
        for (let p of points) {
            while (lower.length >= 2 && cross(lower[lower.length-2], lower[lower.length-1], p) <= 0) lower.pop();
            lower.push(p);
        }
        const upper = [];
        for (let i = points.length - 1; i >= 0; i--) {
            const p = points[i];
            while (upper.length >= 2 && cross(upper[upper.length-2], upper[upper.length-1], p) <= 0) upper.pop();
            upper.push(p);
        }
        upper.pop();
        lower.pop();
        return lower.concat(upper);
        function cross(a, b, c) {
            return (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
        }
    }

    function smoothHull(hull) {
        if (!hull || hull.length < 3) return hull;
        const smoothed = [];
        const len = hull.length;
        const smoothingFactor = 0.4;
        for (let i = 0; i < len; i++) {
            const prev = hull[(i - 1 + len) % len];
            const current = hull[i];
            const next = hull[(i + 1) % len];
            const smoothedX = current.x * (1 - smoothingFactor) + (prev.x + next.x) * smoothingFactor / 2;
            const smoothedY = current.y * (1 - smoothingFactor) + (prev.y + next.y) * smoothingFactor / 2;
            smoothed.push({ x: smoothedX, y: smoothedY });
        }
        return smoothed;
    }

    // 스플라인 버텍스 포인트 개수 증가 함수 (세밀화)
    function increaseSplineVertices(hull) {
        if (!hull || hull.length < 3) return hull;
        
        const increased = [];
        const len = hull.length;
        
        for (let i = 0; i < len; i++) {
            const current = hull[i];
            const next = hull[(i + 1) % len];
            
            // 현재 점 추가
            increased.push(current);
            
            // 현재 점과 다음 점 사이에 2개의 추가 점 삽입
            const dx = next.x - current.x;
            const dy = next.y - current.y;
            
            // 첫 번째 중간점 (1/3 지점)
            increased.push({
                x: current.x + dx * 0.33,
                y: current.y + dy * 0.33
            });
            
            // 두 번째 중간점 (2/3 지점)
            increased.push({
                x: current.x + dx * 0.67,
                y: current.y + dy * 0.67
            });
        }
        
        return increased;
    }

    // 스플라인 버텍스 포인트들을 물리 시뮬레이션 노드로 변환
    function getSplineVertexNodes(groupKey) {
        if (!commonValuesBlobData[groupKey]) return [];
        
        const splinePoints = commonValuesBlobData[groupKey];
        const vertexNodes = [];
        
        splinePoints.forEach((point, index) => {
            vertexNodes.push({
                id: `spline_vertex_${groupKey}_${index}`,
                x: point.x,
                y: point.y,
                groupKey: groupKey,
                type: 'spline_vertex',
                mass: 0.5, // 가벼운 질량으로 설정
                fixed: false // 움직일 수 있도록 설정
            });
        });
        
        return vertexNodes;
    }
    function drawSmoothCurve(ctx, points) {
        if (!points || points.length < 3) return;
        ctx.beginPath();
        ctx.moveTo(points[0].x, points[0].y);
        for (let i = 0; i < points.length; i++) {
            const p0 = points[(i - 1 + points.length) % points.length];
            const p1 = points[i];
            const p2 = points[(i + 1) % points.length];
            const p3 = points[(i + 2) % points.length];
            // Catmull-Rom to Bezier 변환
            const cp1x = p1.x + (p2.x - p0.x) / 6;
            const cp1y = p1.y + (p2.y - p0.y) / 6;
            const cp2x = p2.x - (p3.x - p1.x) / 6;
            const cp2y = p2.y - (p3.y - p1.y) / 6;
            ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
        }
        ctx.closePath();
    }
// ... 기존 코드 ...
    // 노드 외곽점 샘플링 함수 (더 부드러운 스플라인을 위해 더 많은 점 생성)
    // 그룹별로 겹침을 최소화하기 위해 offset을 더 크게 적용
    function getNodeOutlinePoints(network, nodeId, offset = 48) {
        let pos;
        try {
            pos = network.getPosition(nodeId);
        } catch (e) {
            // 노드가 존재하지 않는 경우 빈 배열 반환
            return [];
        }
        const node = network.body.nodes[nodeId];
        if (!pos || !node) return [];
        const width = (node.shapeObj && node.shapeObj.width) || 60;
        const height = (node.shapeObj && node.shapeObj.height) || 30;

        // 네 모서리 좌표
        const corners = [
            { x: pos.x - width / 2, y: pos.y - height / 2 },
            { x: pos.x + width / 2, y: pos.y - height / 2 },
            { x: pos.x + width / 2, y: pos.y + height / 2 },
            { x: pos.x - width / 2, y: pos.y + height / 2 }
        ];
        // 박스의 중간점(상, 하, 좌, 우)
        const mids = [
            { x: pos.x, y: pos.y - height / 2 },
            { x: pos.x + width / 2, y: pos.y },
            { x: pos.x, y: pos.y + height / 2 },
            { x: pos.x - width / 2, y: pos.y }
        ];

        // 각 꼭지점과 중간점을 박스 중심에서 offset만큼 이동
        const allPoints = corners.concat(mids).map(pt => {
            const dx = pt.x - pos.x;
            const dy = pt.y - pos.y;
            const length = Math.sqrt(dx * dx + dy * dy) || 1;
            return {
                x: pt.x + (dx / length) * offset,
                y: pt.y + (dy / length) * offset
            };
        });
        return allPoints;
    }

    // 전역 변수 사용 (상태 유지)
    
    // 네트워크가 그려진 후 그룹 blob을 그림
    network.on('beforeDrawing', function(ctx) {
        // 1. blob 영역 먼저 그림 (노드/엣지 아래)
        // 선택되지 않은 스플라인들을 먼저 그리기
        valueKeys.forEach(key => {
            if (window.selectedCommonValuesBlob === key || window.hoveredBlob === key) {
                return; // 선택된 스플라인과 호버된 스플라인은 나중에 그리기
            }
            drawSplineForGroup(ctx, key);
        });
        
        // 2. 선택된 스플라인을 그리기 (레이어 상단)
        if (window.selectedCommonValuesBlob) {
            drawSplineForGroup(ctx, window.selectedCommonValuesBlob);
        }
        
        // 3. 호버된 스플라인을 가장 마지막에 그리기 (최상단)
        if (window.hoveredBlob && window.hoveredBlob !== window.selectedCommonValuesBlob) {
            drawSplineForGroup(ctx, window.hoveredBlob);
        }
    });
    
    // 스플라인 그리기 함수
    function drawSplineForGroup(ctx, key) {
            const ids = valueCourseIds[key];
            if (!ids.length) {
                return;
            }
            let outlinePoints = [];
            ids.forEach(id => {
                const points = getNodeOutlinePoints(network, id, 100); // offset을 크게 적용
                outlinePoints = outlinePoints.concat(points);
            });
            
            outlinePoints.forEach((pt, idx) => {
                
            });
            
            if (outlinePoints.length < 3) {
                return;
            }
            let hull = convexHull(outlinePoints);
            // 스플라인 버텍스 포인트 개수 증가
            hull = increaseSplineVertices(hull);
            
            // 🌟 시각적 스플라인과 클릭 감지 경계를 분리
            // 시각적 스플라인: 더 부드럽게 처리
            let visualHull = [...hull];
            for (let i = 0; i < 3; i++) visualHull = smoothHull(visualHull); // smoothing 3회
            
            // 🔧 클릭 감지 경계: 시각적 스플라인과 유사하게 만들되 약간만 확장
            let clickBoundary = expandPolygon(visualHull, 3); // 3픽셀만 확장
            
            // 시각적 렌더링을 위한 데이터는 별도 저장
            if (!window.commonValuesVisualData) {
                window.commonValuesVisualData = {};
            }
            window.commonValuesVisualData[key] = visualHull;
            
            // 클릭 감지용 경계 저장
            commonValuesBlobData[key] = clickBoundary;
            
            // blob 색상 및 강조 효과 개선
            ctx.save();
            
            // 선택/호버 상태에 따른 투명도 설정
            let alpha = 0.56; // 기본
        if (window.selectedCommonValuesBlob === key) {
            alpha = 1.95; // 선택됨 (더 진하게)
        } else if (window.hoveredBlob === key) {
            alpha = 0.65; // 호버됨 (선택과 동일하게 진하게)
            }
            ctx.globalAlpha = alpha;
            ctx.fillStyle = groupBgColors[key] || 'rgba(33,150,243,0.16)';

            // 선택/호버 상태에 따른 테두리 설정
            const strokeColor = groupColors[key] || '#666';
            ctx.strokeStyle = strokeColor;
            let lineWidth = 2; // 기본
        if (window.selectedCommonValuesBlob === key) {
                lineWidth = 4; // 선택됨
            } else if (hoveredBlob === key) {
                lineWidth = 3; // 호버됨
            }
            ctx.lineWidth = lineWidth;
            // 점선 제거
            // ctx.setLineDash([6, 2]); // 점선 패턴 제거
            // 🌟 시각적 렌더링은 부드러운 시각용 데이터 사용
            const renderData = window.commonValuesVisualData && window.commonValuesVisualData[key] 
                             ? window.commonValuesVisualData[key] 
                             : hull;
            drawSmoothCurve(ctx, renderData);
            ctx.fill();
            ctx.stroke();
            // ctx.setLineDash([]); // 점선 패턴 초기화 제거
            ctx.restore();

            
            // 그룹명 라벨 표시 (중앙)
            if (ids.length > 0) {
                // 중앙점 계산
                let centerX = 0, centerY = 0, validNodeCount = 0;
                ids.forEach(id => {
                    let pos;
                    try {
                        pos = network.getPosition(id);
                    } catch (e) {
                        // 노드가 존재하지 않는 경우 무시
                        return;
                    }
                    if (pos) {
                        centerX += pos.x; centerY += pos.y;
                        validNodeCount++;
                    }
                });
                if (validNodeCount > 0) {
                    centerX /= validNodeCount; 
                    centerY /= validNodeCount;
                } else {
                    // 유효한 노드가 없으면 라벨 표시 안함
                    return;
                }
                ctx.save();
                ctx.globalAlpha = 1;
                // 선택/호버 상태에 따른 폰트 스타일 설정
                let fontSize = 26;
                if (hoveredLabel === key) {
                    fontSize = 32; // 호버 시 폰트 크기 증가
                }
                ctx.font = `bold ${fontSize}px Noto Sans KR, sans-serif`;
                
                let textColor;
            if (window.selectedCommonValuesBlob === key) {
                    textColor = groupColors[key] || '#333'; // 선택됨
                } else if (hoveredBlob === key || hoveredLabel === key) {
                    textColor = 'rgba(85, 85, 85, 0.8)'; // 호버됨
                } else {
                    textColor = 'rgba(127, 127, 127, 0.29)'; // 기본 (회색)
                }
                ctx.fillStyle = textColor;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.strokeStyle = 'white';
                ctx.lineWidth = 5;
                const groupLabel = commonValuesGroupNames[key] || key;
                
                // 라벨 텍스트 크기 측정 및 위치 저장
                const textMetrics = ctx.measureText(groupLabel);
                const labelWidth = textMetrics.width;
                const labelHeight = 30; // 폰트 크기 26px 기준으로 약간 여유 있게
                
                // 캔버스 좌표계로 저장 (DOM 좌표로 변환하지 않음)
                groupLabelPositions.set(key, {
                    x: centerX,
                    y: centerY,
                    width: labelWidth,
                    height: labelHeight
                });
                
                ctx.strokeText(groupLabel, centerX, centerY);
                ctx.fillText(groupLabel, centerX, centerY);
                ctx.restore();
            }
    }

    // 🎯 정밀한 스플라인 경계 생성 함수 - 시각적 스플라인의 실제 곡선을 정밀 추적
    function generatePreciseSplineBoundary(visualHull, tolerance = 2) {
        if (!visualHull || visualHull.length < 3) return visualHull;
        
        const precisePoints = [];
        const samplesPerSegment = 8; // 세그먼트당 샘플 수 증가
        
        for (let i = 0; i < visualHull.length; i++) {
            const current = visualHull[i];
            const next = visualHull[(i + 1) % visualHull.length];
            
            // 🔍 각 세그먼트를 세밀하게 샘플링
            for (let j = 0; j < samplesPerSegment; j++) {
                const t = j / samplesPerSegment;
                
                // 🌟 곡선 보간 (부드러운 스플라인 효과)
                const prevPoint = visualHull[(i - 1 + visualHull.length) % visualHull.length];
                const nextNext = visualHull[(i + 2) % visualHull.length];
                
                // Catmull-Rom 곡선 보간으로 부드러운 곡선 생성
                const interpolatedPoint = catmullRomInterpolation(prevPoint, current, next, nextNext, t);
                
                // 🎯 곡률에 따른 적응형 확장
                const curvature = calculateCurvature(prevPoint, current, next);
                const adaptiveTolerance = tolerance * (1 + curvature * 0.5); // 곡선 부분은 더 많이 확장
                
                // 법선 벡터 계산 (곡선에 수직)
                const tangent = {
                    x: next.x - current.x,
                    y: next.y - current.y
                };
                const tangentLength = Math.sqrt(tangent.x * tangent.x + tangent.y * tangent.y) || 1;
                const normal = {
                    x: -tangent.y / tangentLength,
                    y: tangent.x / tangentLength
                };
                
                // 🌟 정밀한 경계점 생성 (안쪽과 바깥쪽)
                precisePoints.push({
                    x: interpolatedPoint.x + normal.x * adaptiveTolerance,
                    y: interpolatedPoint.y + normal.y * adaptiveTolerance
                });
            }
        }
        
        // 🔧 중복점 제거 및 최적화
        const optimizedPoints = precisePoints.filter((point, index) => {
            if (index === 0) return true;
            const prev = precisePoints[index - 1];
            const distance = Math.sqrt((point.x - prev.x) ** 2 + (point.y - prev.y) ** 2);
            return distance > 1; // 1픽셀 이상 떨어진 점만 유지
        });
        
        return optimizedPoints.length > 3 ? optimizedPoints : visualHull;
    }
    
    // 🌟 Catmull-Rom 스플라인 보간 함수
    function catmullRomInterpolation(p0, p1, p2, p3, t) {
        const t2 = t * t;
        const t3 = t2 * t;
        
        // Catmull-Rom 공식
        const x = 0.5 * (
            2 * p1.x +
            (-p0.x + p2.x) * t +
            (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
            (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3
        );
        
        const y = 0.5 * (
            2 * p1.y +
            (-p0.y + p2.y) * t +
            (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
            (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3
        );
        
        return { x, y };
    }
    
    // 🔍 곡률 계산 함수 - 곡선의 굽힘 정도 측정
    function calculateCurvature(p1, p2, p3) {
        // 세 점으로 이루어진 각도의 곡률 계산
        const v1 = { x: p2.x - p1.x, y: p2.y - p1.y };
        const v2 = { x: p3.x - p2.x, y: p3.y - p2.y };
        
        const v1Length = Math.sqrt(v1.x * v1.x + v1.y * v1.y) || 1;
        const v2Length = Math.sqrt(v2.x * v2.x + v2.y * v2.y) || 1;
        
        // 정규화된 벡터
        const nv1 = { x: v1.x / v1Length, y: v1.y / v1Length };
        const nv2 = { x: v2.x / v2Length, y: v2.y / v2Length };
        
        // 외적으로 곡률 계산 (0: 직선, 1: 최대 곡선)
        const crossProduct = Math.abs(nv1.x * nv2.y - nv1.y * nv2.x);
        return Math.min(crossProduct, 1);
    }

    // 점이 폴리곤 내부에 있는지 확인하는 함수 (개선된 경계 처리)
    function isPointInPolygon(point, polygon) {
        if (!point || !polygon || polygon.length < 3) {
            return false;
        }
        
        // 🔧 좌표값 유효성 검사
        if (typeof point.x !== 'number' || typeof point.y !== 'number' || 
            isNaN(point.x) || isNaN(point.y)) {
            return false;
        }
        
        // 🎯 고정밀 ray casting 알고리즘 - 부동소수점 정확도 개선
        let inside = false;
        const epsilon = 1e-10; // 부동소수점 오차 허용범위
        
        for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
            const pi = polygon[i];
            const pj = polygon[j];
            
            // 🔧 폴리곤 좌표값 유효성 검사
            if (!pi || !pj || typeof pi.x !== 'number' || typeof pi.y !== 'number' ||
                typeof pj.x !== 'number' || typeof pj.y !== 'number' ||
                isNaN(pi.x) || isNaN(pi.y) || isNaN(pj.x) || isNaN(pj.y)) {
                continue;
            }
            
            // 🌟 정밀한 경계 판정 - 부동소수점 오차 고려
            const yiCondition = (pi.y > point.y + epsilon);
            const yjCondition = (pj.y > point.y + epsilon);
            
            // 🎯 더 정확한 교점 계산
            if (yiCondition !== yjCondition) {
                const denominator = pj.y - pi.y;
                if (Math.abs(denominator) > epsilon) { // 0으로 나누기 방지
                    const intersectX = (pj.x - pi.x) * (point.y - pi.y) / denominator + pi.x;
                    
                    // 🔧 경계선 위의 점 처리 개선
                    if (Math.abs(point.x - intersectX) < epsilon) {
                        return true; // 경계선 위의 점은 내부로 간주
                    }
                    
                    if (point.x < intersectX - epsilon) {
                        inside = !inside;
                    }
                }
            }
        }
        
        return inside;
    }
    
    // 🎯 보완적 스플라인 영역 검사 함수 - 거리 기반 추가 검증
    function isPointInSplineRegion(point, visualHull, clickBoundary, tolerance = 5) {
        // 1차: 기본 폴리곤 검사
        const insideClickBoundary = isPointInPolygon(point, clickBoundary);
        
        if (insideClickBoundary) {
            return true;
        }
        
        // 2차: 시각적 스플라인과의 거리 기반 검증 (경계 근처에서 정밀 검사)
        let minDistanceToSpline = Infinity;
        
        for (let i = 0; i < visualHull.length; i++) {
            const current = visualHull[i];
            const next = visualHull[(i + 1) % visualHull.length];
            
            // 🔍 선분과 점 사이의 최단거리 계산
            const distance = distanceToLineSegment(point, current, next);
            minDistanceToSpline = Math.min(minDistanceToSpline, distance);
        }
        
        // 🎯 스플라인과의 거리가 허용 범위 내이고, 대략적으로 내부 영역인 경우 true
        if (minDistanceToSpline <= tolerance) {
            // 중심점 계산
            const center = calculatePolygonCenter(visualHull);
            const distanceToCenter = Math.sqrt((point.x - center.x) ** 2 + (point.y - center.y) ** 2);
            const maxRadius = calculateMaxRadius(visualHull, center);
            
            // 중심에서 최대 반지름의 120% 내부에 있으면 스플라인 영역으로 간주
            return distanceToCenter <= maxRadius * 1.2;
        }
        
        return false;
    }
    
    // 🔧 점과 선분 사이의 최단거리 계산
    function distanceToLineSegment(point, lineStart, lineEnd) {
        const A = point.x - lineStart.x;
        const B = point.y - lineStart.y;
        const C = lineEnd.x - lineStart.x;
        const D = lineEnd.y - lineStart.y;
        
        const dot = A * C + B * D;
        const lenSq = C * C + D * D;
        
        if (lenSq === 0) {
            // 선분의 길이가 0 (점과 점)
            return Math.sqrt(A * A + B * B);
        }
        
        const param = dot / lenSq;
        
        let xx, yy;
        if (param < 0) {
            xx = lineStart.x;
            yy = lineStart.y;
        } else if (param > 1) {
            xx = lineEnd.x;
            yy = lineEnd.y;
        } else {
            xx = lineStart.x + param * C;
            yy = lineStart.y + param * D;
        }
        
        const dx = point.x - xx;
        const dy = point.y - yy;
        return Math.sqrt(dx * dx + dy * dy);
    }
    
    // 🌟 폴리곤 중심점 계산
    function calculatePolygonCenter(polygon) {
        let centerX = 0, centerY = 0;
        for (const point of polygon) {
            centerX += point.x;
            centerY += point.y;
        }
        return {
            x: centerX / polygon.length,
            y: centerY / polygon.length
        };
    }
    
    // 🔍 중심점에서 폴리곤 경계까지의 최대 반지름 계산
    function calculateMaxRadius(polygon, center) {
        let maxRadius = 0;
        for (const point of polygon) {
            const distance = Math.sqrt((point.x - center.x) ** 2 + (point.y - center.y) ** 2);
            maxRadius = Math.max(maxRadius, distance);
        }
        return maxRadius;
    }
    
    // 🔧 스플라인 영역 감지 성능 최적화 - 캐시 시스템
    const splineRegionCache = new Map();
    let lastCacheUpdateTime = 0;
    const CACHE_LIFETIME = 1000; // 1초 캐시
    
    function isPointInSplineRegionOptimized(point, groupKey, tolerance = 3) {
        const now = Date.now();
        const cacheKey = `${groupKey}_${Math.round(point.x)}_${Math.round(point.y)}_${tolerance}`;
        
        // 🚀 캐시 체크
        if (now - lastCacheUpdateTime < CACHE_LIFETIME && splineRegionCache.has(cacheKey)) {
            return splineRegionCache.get(cacheKey);
        }
        
        // 캐시 만료 시 정리
        if (now - lastCacheUpdateTime >= CACHE_LIFETIME) {
            splineRegionCache.clear();
            lastCacheUpdateTime = now;
        }
        
        // 실제 계산
        const clickBoundary = commonValuesBlobData[groupKey];
        const visualHull = window.commonValuesVisualData && window.commonValuesVisualData[groupKey] 
                         ? window.commonValuesVisualData[groupKey] 
                         : clickBoundary;
        
        if (!clickBoundary || !visualHull) {
            splineRegionCache.set(cacheKey, false);
            return false;
        }
        
        const result = isPointInSplineRegion(point, visualHull, clickBoundary, tolerance);
        splineRegionCache.set(cacheKey, result);
        return result;
    }
    
    // 🎯 스플라인 영역 디버깅 도구
    window.debugSplineRegion = function(groupKey, showBoundaries = true) {
        console.log(`🔍 Debugging spline region for group: ${groupKey}`);
        
        const clickBoundary = commonValuesBlobData[groupKey];
        const visualHull = window.commonValuesVisualData && window.commonValuesVisualData[groupKey];
        
        if (!clickBoundary) {
            console.log('❌ No click boundary found');
            return;
        }
        
        console.log('📊 Spline region info:', {
            groupKey,
            clickBoundaryPoints: clickBoundary.length,
            visualHullPoints: visualHull ? visualHull.length : 0,
            clickBoundary: clickBoundary.slice(0, 5).map(p => `(${Math.round(p.x)}, ${Math.round(p.y)})`),
            visualHull: visualHull ? visualHull.slice(0, 5).map(p => `(${Math.round(p.x)}, ${Math.round(p.y)})`) : null
        });
        
        // 경계 시각화 (개발자 도구용)
        if (showBoundaries && window.network) {
            const canvas = container.querySelector('canvas');
            const ctx = canvas.getContext('2d');
            
            // 클릭 경계 (빨간색)
            ctx.strokeStyle = 'red';
            ctx.lineWidth = 2;
            ctx.beginPath();
            clickBoundary.forEach((point, i) => {
                const canvasPoint = network.canvasToDOM(point);
                if (i === 0) ctx.moveTo(canvasPoint.x, canvasPoint.y);
                else ctx.lineTo(canvasPoint.x, canvasPoint.y);
            });
            ctx.closePath();
            ctx.stroke();
            
            // 시각적 경계 (파란색)
            if (visualHull) {
                ctx.strokeStyle = 'blue';
                ctx.lineWidth = 1;
                ctx.beginPath();
                visualHull.forEach((point, i) => {
                    const canvasPoint = network.canvasToDOM(point);
                    if (i === 0) ctx.moveTo(canvasPoint.x, canvasPoint.y);
                    else ctx.lineTo(canvasPoint.x, canvasPoint.y);
                });
                ctx.closePath();
                ctx.stroke();
            }
        }
    };
    
    // 폴리곤을 지정한 거리만큼 확장하는 함수
    function expandPolygon(polygon, expandDistance) {
        if (!polygon || polygon.length < 3) return polygon;
        
        const expanded = [];
        const len = polygon.length;
        
        for (let i = 0; i < len; i++) {
            const current = polygon[i];
            const prev = polygon[(i - 1 + len) % len];
            const next = polygon[(i + 1) % len];
            
            // 이전 점과의 벡터
            const v1x = current.x - prev.x;
            const v1y = current.y - prev.y;
            const v1len = Math.sqrt(v1x * v1x + v1y * v1y);
            
            // 다음 점과의 벡터
            const v2x = next.x - current.x;
            const v2y = next.y - current.y;
            const v2len = Math.sqrt(v2x * v2x + v2y * v2y);
            
            if (v1len === 0 || v2len === 0) {
                expanded.push({x: current.x, y: current.y});
                continue;
            }
            
            // 정규화된 벡터들
            const n1x = v1x / v1len;
            const n1y = v1y / v1len;
            const n2x = v2x / v2len;
            const n2y = v2y / v2len;
            
            // 각 변의 법선 벡터 (외향)
            const norm1x = -n1y;
            const norm1y = n1x;
            const norm2x = -n2y;
            const norm2y = n2x;
            
            // 평균 법선 벡터
            let avgNormX = (norm1x + norm2x) / 2;
            let avgNormY = (norm1y + norm2y) / 2;
            const avgNormLen = Math.sqrt(avgNormX * avgNormX + avgNormY * avgNormY);
            
            if (avgNormLen > 0) {
                avgNormX /= avgNormLen;
                avgNormY /= avgNormLen;
                
                // 확장된 점
                expanded.push({
                    x: current.x + avgNormX * expandDistance,
                    y: current.y + avgNormY * expandDistance
                });
            } else {
                expanded.push({x: current.x, y: current.y});
            }
        }
        
        return expanded;
    }

    // 그룹 드래그 관련 변수
    let isDraggingGroup = false;
    let draggedGroupKey = null;
    let dragStartPosition = null;
    let groupOriginalPositions = {};

    // 스플라인 선택 지속성 설정 (전역 변수)
    window.splineSelectionPersistent = false; // 기본값: 일반 모드 (한 번 클릭으로 선택/해제)
    
    // blob 커브 클릭 및 드래그 이벤트 처리
    network.on('click', function(params) {
        // 노드 클릭 시에는 스플라인 선택을 유지
        if (params.nodes.length > 0) {
            return;
        }
        
        // 그룹 폴리곤 클릭 시 선택/선택해제, 빈 영역 클릭 시 선택 해제
        if (params.nodes.length === 0) {
            const canvasPosition = params.pointer.canvas;
            
            // 먼저 그룹 라벨 클릭 체크 (우선순위)
            let clickedLabel = null;
            groupLabelPositions.forEach((labelPos, groupKey) => {
                // 라벨 위치를 현재 뷰포트에 맞게 변환
                const viewPos = network.canvasToDOM({x: labelPos.x, y: labelPos.y});
                const currentLabelX = viewPos.x * network.body.view.scale + network.body.view.translation.x;
                const currentLabelY = viewPos.y * network.body.view.scale + network.body.view.translation.y;
                
                const halfWidth = labelPos.width / 2;
                const halfHeight = labelPos.height / 2;
                
                if (canvasPosition.x >= currentLabelX - halfWidth && 
                    canvasPosition.x <= currentLabelX + halfWidth &&
                    canvasPosition.y >= currentLabelY - halfHeight && 
                    canvasPosition.y <= currentLabelY + halfHeight) {
                    clickedLabel = groupKey;
                }
            });
            
            if (clickedLabel) {
                // 라벨 클릭 시 해당 그룹 선택/선택해제
                window.selectedCommonValuesBlob = window.selectedCommonValuesBlob === clickedLabel ? null : clickedLabel;
                updateNodeHighlight();
                network.redraw();
                return;
            }
            
            // 라벨이 클릭되지 않은 경우 기존 스플라인 클릭 체크
            let clickedBlob = null;
            for (const key of valueKeys) {
                if (commonValuesBlobData[key]) {
                    // 🎯 정밀한 스플라인 영역 검사 사용
                    const visualHull = window.commonValuesVisualData && window.commonValuesVisualData[key] 
                                     ? window.commonValuesVisualData[key] 
                                     : commonValuesBlobData[key];
                    
                    if (isPointInSplineRegion(canvasPosition, visualHull, commonValuesBlobData[key], 3)) {
                        clickedBlob = key;
                        break;
                    }
                }
            }
            
            if (clickedBlob) {
                // 🔧 디버깅: 클릭 위치와 폴리곤 정보 로그
                if (window.DEBUG_SPLINE_CLICKS) {
                    console.log('Spline clicked:', {
                        blob: clickedBlob,
                        clickPos: canvasPosition,
                        polygon: commonValuesBlobData[clickedBlob],
                        visualData: window.commonValuesVisualData[clickedBlob]
                    });
                }
                
                // 같은 그룹 클릭 시 선택해제, 다른 그룹 클릭 시 선택 변경
                window.selectedCommonValuesBlob = window.selectedCommonValuesBlob === clickedBlob ? null : clickedBlob;
                
                // 🌟 그룹스플라인 클릭 시 새로운 물리효과 작동
                triggerSplinePhysicsEffect(clickedBlob, canvasPosition);
                
                updateNodeHighlight();
                network.redraw();
            } else {
                // 🔧 디버깅: 빈 영역 클릭 정보 로그
                if (window.DEBUG_SPLINE_CLICKS) {
                    console.log('Empty area clicked:', {
                        clickPos: canvasPosition,
                        checkedPolygons: valueKeys.map(k => {
                            const visualHull = window.commonValuesVisualData && window.commonValuesVisualData[k] 
                                             ? window.commonValuesVisualData[k] 
                                             : commonValuesBlobData[k];
                            return {
                                key: k,
                                polygon: commonValuesBlobData[k],
                                visualHull: visualHull,
                                isInside: commonValuesBlobData[k] ? isPointInSplineRegion(canvasPosition, visualHull, commonValuesBlobData[k], 3) : false
                            };
                        })
                    });
                }
                
                // 빈 영역 클릭 시 선택 해제
                if (window.selectedCommonValuesBlob) {
                    window.selectedCommonValuesBlob = null;
                    updateNodeHighlight();
                    network.redraw();
                }
            }
        }
    });

    // 마우스 호버 시 스플라인 하이라이트
    let hoveredBlob = null;
    window.hoveredBlob = null; // 전역 변수로 설정
    let hoveredLabel = null; // 호버된 라벨 추적
    network.on('hoverNode', function(params) {
        // 노드 호버 시에도 스플라인 호버 상태 유지
        // 스플라인 호버 해제하지 않음
    });
    
    // 직접 마우스 이벤트로 드래그 처리
    let isMouseDown = false;
    let mouseDownPosition = null;
    
    container.addEventListener('mousedown', function(event) {
        // 좌클릭만 처리
        if (event.button !== 0) return;
        
        const rect = container.getBoundingClientRect();
        const canvasPosition = {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top
        };
        
        // 해당 위치의 노드 확인 - 노드가 있으면 스플라인 드래그 방지
        const nodeAtPosition = network.getNodeAt(canvasPosition);
        if (nodeAtPosition) {
            return;
        }
        
        // vis.js 캔버스 좌표계로 직접 변환
        const canvasPos = network.DOMtoCanvas(canvasPosition);
        
        // 🎯 정밀한 스플라인 영역 내부 클릭 확인
        for (const key of valueKeys) {
            if (commonValuesBlobData[key]) {
                const visualHull = window.commonValuesVisualData && window.commonValuesVisualData[key] 
                                 ? window.commonValuesVisualData[key] 
                                 : commonValuesBlobData[key];
                
                if (isPointInSplineRegion(canvasPos, visualHull, commonValuesBlobData[key], 3)) {
                isMouseDown = true;
                mouseDownPosition = canvasPos;
                isDraggingGroup = true;
                draggedGroupKey = key;
                dragStartPosition = canvasPos;
                
                // 그룹 내 노드들의 원래 위치 저장
                groupOriginalPositions = {};
                const groupNodeIds = valueCourseIds[key];
                
                // 🔍 데이터 일치성 검증 - 네트워크에 실제 존재하는 노드만 필터링
                const validGroupNodeIds = groupNodeIds ? groupNodeIds.filter(nodeId => {
                    try {
                        // 1차 검증: 네트워크에 노드가 존재하는지 확인
                        const position = network.getPosition(nodeId);
                        
                        // 2차 검증: 위치 정보가 유효한지 확인
                        if (position && typeof position.x === 'number' && typeof position.y === 'number') {
                            return true;
                        } else {
                            return false;
                        }
                    } catch (e) {
                        // 노드가 네트워크에 존재하지 않는 경우
                        if (nodeId.startsWith('extracurricular-')) {
                            const name = window.extracurricularNameMap ? window.extracurricularNameMap[nodeId] : 'unknown';
                        } else {
                        }
                        return false;
                    }
                }) : [];
                
                if (validGroupNodeIds && validGroupNodeIds.length > 0) {
                    validGroupNodeIds.forEach(nodeId => {
                        let nodePosition;
                        try {
                            nodePosition = network.getPosition(nodeId);
                            if (nodePosition && typeof nodePosition.x === 'number' && typeof nodePosition.y === 'number') {
                                groupOriginalPositions[nodeId] = { x: nodePosition.x, y: nodePosition.y };
                            }
                        } catch (e) {
                            // 🚨 노드가 존재하지 않는 경우 무시 (데이터 불일치 상황)
                            return;
                        }
                    });
                }
                
                // 물리 시뮬레이션과 상호작용 비활성화, 반발력 시스템 일시 정지
                network.setOptions({
                    physics: { enabled: false },
                    interaction: {
                        dragNodes: false,
                        dragView: false
                    }
                });
                
                // 그룹 드래그 중에도 반발력 시스템 계속 작동
                
                container.style.cursor = 'grabbing';
                window.selectedCommonValuesBlob = key;
                updateNodeHighlight();
                
                event.preventDefault();
                break;
                }
            }
        }
    });

    // 마우스 이동 이벤트 (호버 + 드래그)
    container.addEventListener('mousemove', function(event) {
        const rect = container.getBoundingClientRect();
        const canvasPosition = {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top
        };
        
        // vis.js 캔버스 좌표계로 직접 변환
        const canvasPos = network.DOMtoCanvas(canvasPosition);
        
        // 드래그 중인 경우
        if (isDraggingGroup && draggedGroupKey && dragStartPosition) {
            const deltaX = canvasPos.x - dragStartPosition.x;
            const deltaY = canvasPos.y - dragStartPosition.y;
            
            // 그룹 내 모든 노드들을 같이 이동 (배치 처리)
            const groupNodeIds = valueCourseIds[draggedGroupKey];
            
            if (groupNodeIds && groupNodeIds.length > 0) {
                const updatePositions = {};
                
                groupNodeIds.forEach(nodeId => {
                    const originalPos = groupOriginalPositions[nodeId];
                    if (originalPos) {
                        const newX = originalPos.x + deltaX;
                        const newY = originalPos.y + deltaY;
                        updatePositions[nodeId] = { x: newX, y: newY };
                    }
                });
                
                // 한 번에 모든 노드 위치 업데이트
                try {
                    Object.entries(updatePositions).forEach(([nodeId, pos]) => {
                        network.moveNode(nodeId, pos.x, pos.y);
                    });
                } catch (error) {
                    // 노드 이동 실패 시 무시
                }
                
                // 실시간 폴리곤 업데이트 (throttled)
                if (!window.dragUpdateTimer) {
                    window.dragUpdateTimer = setTimeout(() => {
                        updateGroupBoundary(draggedGroupKey);
                        
                        // 🔧 드래그 중 전체 네트워크 중심점 유지
                        maintainGlobalNetworkCenter();
                        
                        window.dragUpdateTimer = null;
                    }, 16); // ~60fps
                }
            }
        }
        // 호버 감지 (드래그 중이 아닐 때만)
        else {
            // 노드가 있는 위치는 호버하지 않음
            const nodeAtPosition = network.getNodeAt(canvasPosition);
            let newHoveredBlob = null;
            
            if (!nodeAtPosition) {
                // 먼저 그룹 라벨 호버 체크 (우선순위)
                let newHoveredLabel = null;
                groupLabelPositions.forEach((labelPos, groupKey) => {
                    // 라벨 위치를 현재 뷰포트에 맞게 변환
                    const viewPos = network.canvasToDOM({x: labelPos.x, y: labelPos.y});
                    const currentLabelX = viewPos.x * network.body.view.scale + network.body.view.translation.x;
                    const currentLabelY = viewPos.y * network.body.view.scale + network.body.view.translation.y;
                    
                    const halfWidth = labelPos.width / 2;
                    const halfHeight = labelPos.height / 2;
                    
                    // canvasPosition (DOM 좌표)와 비교
                    if (canvasPosition.x >= currentLabelX - halfWidth && 
                        canvasPosition.x <= currentLabelX + halfWidth &&
                        canvasPosition.y >= currentLabelY - halfHeight && 
                        canvasPosition.y <= currentLabelY + halfHeight) {
                        newHoveredLabel = groupKey;
                    }
                });
                
                // 라벨 호버 상태 업데이트
                if (hoveredLabel !== newHoveredLabel) {
                    hoveredLabel = newHoveredLabel;
                    network.redraw(); // 라벨 호버 상태 변경 시 다시 그리기
                }
                
                if (newHoveredLabel) {
                    newHoveredBlob = newHoveredLabel;
                } else {
                    // 🎯 라벨 호버가 없는 경우 정밀한 스플라인 호버 체크
                    for (const key of valueKeys) {
                        if (commonValuesBlobData[key]) {
                            const visualHull = window.commonValuesVisualData && window.commonValuesVisualData[key] 
                                             ? window.commonValuesVisualData[key] 
                                             : commonValuesBlobData[key];
                            
                            if (isPointInSplineRegion(canvasPos, visualHull, commonValuesBlobData[key], 3)) {
                                newHoveredBlob = key;
                                break;
                            }
                        }
                    }
                }
            } else {
                // 노드 위에 마우스가 있을 때 라벨 호버 상태 초기화
                if (hoveredLabel) {
                    hoveredLabel = null;
                    network.redraw();
                }
            }
            
            // 호버 상태가 변경된 경우에만 다시 그리기
            if (hoveredBlob !== newHoveredBlob) {
                hoveredBlob = newHoveredBlob;
                
                // 커서 스타일 변경
                if (!isDraggingGroup) {
                    container.style.cursor = hoveredBlob ? 'pointer' : 'default';
                }
                
                network.redraw();
            }
        }
    });
    
    // 마우스 업 이벤트 (드래그 종료)
    container.addEventListener('mouseup', function(event) {
        if (isDraggingGroup) {
            
            const currentGroupKey = draggedGroupKey;
            
            // 타이머 정리
            if (window.dragUpdateTimer) {
                clearTimeout(window.dragUpdateTimer);
                window.dragUpdateTimer = null;
            }
            
            isDraggingGroup = false;
            draggedGroupKey = null;
            dragStartPosition = null;
            groupOriginalPositions = {};
            isMouseDown = false;
            mouseDownPosition = null;
            
            // 🔧 물리 시뮬레이션과 상호작용 점진적 재활성화 (응축 현상 방지)
            // 먼저 안정화 없이 물리만 활성화
            network.setOptions({
                physics: { 
                    enabled: true,
                    stabilization: { enabled: false } // 안정화 비활성화
                },
                interaction: {
                    dragNodes: true,
                    dragView: true
                }
            });
            
            // 잠시 후 안정화 다시 활성화 (부드럽게)
            setTimeout(() => {
                network.setOptions({
                    physics: { 
                        enabled: true,
                        stabilization: { 
                            enabled: true,
                            iterations: 50 // 적은 반복으로 부드럽게
                        }
                    }
                });
            }, 500); // 0.5초 후 안정화 재활성화
            
            // 반발력 시스템 상태 확인 (이미 활성화되어 있어야 함) - 비활성화됨
            repulsionSystemActive = false; // 반발력 시스템 비활성화
            
            // 커서 복원
            container.style.cursor = hoveredBlob ? 'pointer' : 'default';
            
            // 최종 그룹 경계 재계산
            if (currentGroupKey) {
                updateGroupBoundary(currentGroupKey);
                
                // 다른 그룹들도 업데이트
                setTimeout(() => {
                    Object.keys(valueCourseIds).forEach(key => {
                        if (key !== currentGroupKey) {
                            updateGroupBoundary(key);
                        }
                    });
                }, 100);
            }
        }
    });
    
    // 전역 mouseup 이벤트 (마우스가 컨테이너 밖으로 나가도 드래그 종료)
    document.addEventListener('mouseup', function(event) {
        if (isDraggingGroup) {
            container.dispatchEvent(new MouseEvent('mouseup', event));
        }
    });

    // 그룹 드래그 시작 (레거시 - 사용되지 않음)
    network.on('dragStart', function(params) {
        // 🔧 드래그 시작 시 재시작 카운터 리셋 (이제 오류가 해결되어 필요시에만 사용)
        window.physicsRestartCount = 0;
    });

    // 그룹 드래그 중
    network.on('dragging', function(params) {
        if (isDraggingGroup && draggedGroupKey && dragStartPosition) {
            const currentPosition = params.pointer.canvas;
            const deltaX = currentPosition.x - dragStartPosition.x;
            const deltaY = currentPosition.y - dragStartPosition.y;
            
            // 그룹 내 모든 노드들을 같이 이동
            const groupNodeIds = valueCourseIds[draggedGroupKey];
            
            // 디버깅: 드래그 상태 확인
            if (!groupNodeIds) {
                return;
            }
            
            if (groupNodeIds && groupNodeIds.length > 0) {
                // 배치로 노드 위치 업데이트 (성능 개선)
                const updatePositions = {};
                groupNodeIds.forEach(nodeId => {
                    const originalPos = groupOriginalPositions[nodeId];
                    if (originalPos) {
                        const newX = originalPos.x + deltaX;
                        const newY = originalPos.y + deltaY;
                        updatePositions[nodeId] = { x: newX, y: newY };
                    }
                });
                
                // 모든 노드 위치 업데이트 (개별 호출)
                Object.entries(updatePositions).forEach(([nodeId, pos]) => {
                    try {
                        network.moveNode(nodeId, pos.x, pos.y);
                    } catch (e) {
                    }
                });
                
                // 실시간 폴리곤 업데이트 (throttle 적용)
                if (!window.dragUpdateTimer) {
                    window.dragUpdateTimer = setTimeout(() => {
                        updateGroupBoundary(draggedGroupKey);
                        
                        // 🔧 드래그 중 전체 네트워크 중심점 유지
                        maintainGlobalNetworkCenter();
                        
                        window.dragUpdateTimer = null;
                    }, 16); // ~60fps
                }
            }
        }
    });

    // 그룹 드래그 종료
    network.on('dragEnd', function(params) {
        // 🔧 드래그 종료 - 드래그 중 건너뛴 엣지/하이라이트 처리 재반영
        try {
            if (typeof window.updateNodeHighlight === 'function') {
                window.updateNodeHighlight();
            }
            if (window.network) {
                window.network.redraw();
            }
        } catch (e) {
            console.warn('드래그 종료 후 상태 갱신 중 오류:', e);
        }

        if (isDraggingGroup) {
            const currentGroupKey = draggedGroupKey; // 현재 그룹키 저장
            
            // 타이머 정리
            if (window.dragUpdateTimer) {
                clearTimeout(window.dragUpdateTimer);
                window.dragUpdateTimer = null;
            }
            
            isDraggingGroup = false;
            draggedGroupKey = null;
            dragStartPosition = null;
            groupOriginalPositions = {};
            
            // 🔧 그룹 스플라인 드래그 완료 시 점진적 재활성화 (응축 현상 방지)
            network.setOptions({
                interaction: {
                    dragView: true, // 캔버스 드래그 재활성화
                    dragNodes: true // 개별 노드 드래그 재활성화
                },
                physics: {
                    enabled: true, // 물리 시뮬레이션 재활성화
                    stabilization: { enabled: false } // 안정화 비활성화
                }
            });
            
            // 잠시 후 안정화 다시 활성화 (부드럽게)
            setTimeout(() => {
                network.setOptions({
                    physics: { 
                        enabled: true,
                        stabilization: { 
                            enabled: true,
                            iterations: 50 // 적은 반복으로 부드럽게
                        }
                    }
                });
            }, 500); // 0.5초 후 안정화 재활성화
            
            // 드래그 완료 시 커서 원래대로 복원
            container.style.cursor = hoveredBlob ? 'pointer' : 'default';
            
            // 최종 그룹 경계 재계산 (즉시 실행)
            if (currentGroupKey) {
                updateGroupBoundary(currentGroupKey);
                
                // 다른 그룹들도 업데이트 (겹침 확인을 위해)
                setTimeout(() => {
                    Object.keys(valueCourseIds).forEach(key => {
                        if (key !== currentGroupKey) {
                            updateGroupBoundary(key);
                        }
                    });
                }, 100);
            }
            
        }
    });
    
    // 노드 하이라이트 업데이트 함수를 전역으로 이동
    window.updateNodeHighlight = function() {
        // 🛡️ 네트워크 객체 안전성 검증
        if (!window.network || !window.network.body || !window.network.body.data) {
            console.warn('네트워크 객체가 초기화되지 않았습니다.');
            return;
        }
        
        // 스플라인 선택 상태와 테이블 헤더 동기화
        syncSplineWithTableHeaders();
        
        // 🔧 vis-network 호환성을 위한 안전한 선택 해제
        try {
            // 드래그 중에는 unselectAll 호출 금지 (내부 상태 충돌 방지)
            if (!(typeof isDraggingGroup !== 'undefined' && isDraggingGroup)) {
                // 🛡️ unselectAll 전에 모든 노드의 font 속성 검증 및 복구
                if (window.network && window.network.body && window.network.body.data && window.network.body.data.nodes) {
                    window.validateAndFixNetworkFonts(window.network);
                }

                // 네트워크 상태 재검증 후 unselectAll
                if (window.network && window.network.body && window.network.body.data) {
                    window.network.unselectAll();
                }
            }
        } catch (error) {
            
            // 🛡️ font 속성 관련 오류인 경우 특별 처리
            if (error.message && error.message.includes('includes') && error.message.includes('getFormattingValues')) {
                console.warn('🛡️ Node 포맷팅 오류 감지 - 폰트 속성 복구 시도');
                try {
                    window.validateAndFixNetworkFonts(window.network);
                    // 복구 후 재시도
                    setTimeout(() => {
                        if (window.network) {
                            window.network.unselectAll();
                        }
                    }, 50);
                } catch (fontFixError) {
                    console.warn('폰트 속성 복구 실패:', fontFixError);
                }
                return;
            }
            
            // 대안: 직접 선택된 노드 목록 초기화
            try {
                if (window.network && window.network.body && window.network.body.selectionHandler) {
                    window.network.body.selectionHandler.unselectAll();
                }
            } catch (innerError) {
                console.warn('대안 선택 해제도 실패:', innerError);
                // 최후의 수단: 네트워크 재초기화 고려
                return;
            }
        }
        
        const nodeUpdate = [];
        // 🛡️ 현재 네트워크의 실제 노드 데이터를 안전하게 가져옵니다
        let currentNodes = [];
        try {
            if (window.network && window.network.body && window.network.body.data && window.network.body.data.nodes) {
                const rawNodes = window.network.body.data.nodes.get();
                
                // 🛡️ 노드 데이터 추가 검증 및 정리
                currentNodes = rawNodes.filter(node => {
                    if (!node || !node.id) {
                        console.warn('유효하지 않은 노드 데이터 발견:', node);
                        return false;
                    }
                    
                    // 노드의 필수 속성들이 올바른지 확인
                    if (node.color && typeof node.color !== 'object') {
                        console.warn(`노드 ${node.id}의 color 속성이 잘못되었습니다:`, node.color);
                        node.color = undefined;
                    }
                    
                    if (node.font && typeof node.font !== 'object') {
                        console.warn(`노드 ${node.id}의 font 속성이 잘못되었습니다:`, node.font);
                        node.font = undefined;
                    }
                    
                    return true;
                });
            }
        } catch (error) {
            console.warn('노드 데이터 가져오기 실패:', error);
            return;
        }
        
        // 선택된 그룹의 노드들 수집 (교과목 + 비교과)
        let selectedGroupNodeIds = [];
        if (window.selectedCommonValuesBlob && valueCourseIds && valueCourseIds[window.selectedCommonValuesBlob]) {
            selectedGroupNodeIds = [...valueCourseIds[window.selectedCommonValuesBlob]];
            
            // 비교과 노드들도 추가
            const valueKey = window.selectedCommonValuesBlob;
            
            // extracurricularTexts의 노드 추가
            if (extracurricularTexts && extracurricularTexts[valueKey]) {
                extracurricularTexts[valueKey].forEach((text, idx) => {
                    const nodeId = `extracurricular-${valueKey}-${idx}`;
                    selectedGroupNodeIds.push(nodeId);
                });
            }
            
            // extracurricularBlocks의 노드 추가
            if (extracurricularBlocks && extracurricularBlocks[valueKey]) {
                extracurricularBlocks[valueKey].forEach((name, idx) => {
                    const nodeId = `extracurricular-block-${valueKey}-${idx}`;
                    selectedGroupNodeIds.push(nodeId);
                });
            }
        }
        
        // 같은 과목분류별로 노드들을 그룹화
        const subjectTypeGroups = {};
        selectedGroupNodeIds.forEach(nodeId => {
            // 비교과 노드인 경우
            if (nodeId.startsWith('extracurricular-')) {
                if (!subjectTypeGroups['비교과']) {
                    subjectTypeGroups['비교과'] = [];
                }
                subjectTypeGroups['비교과'].push(nodeId);
            } else {
                // 일반 교과목인 경우
                const course = courses.find(c => c.id === nodeId);
                if (course && course.subjectType) {
                    if (!subjectTypeGroups[course.subjectType]) {
                        subjectTypeGroups[course.subjectType] = [];
                    }
                    subjectTypeGroups[course.subjectType].push(nodeId);
                }
            }
        });
        
        // 같은 과목분류 내에서 화살표 연결을 위한 엣지 생성
        const subjectTypeEdges = [];
        Object.values(subjectTypeGroups).forEach(nodeIds => {
            if (nodeIds.length > 1) {
                // 그룹 테마 색상 가져오기
                const groupColor = {
                    value1: '#1976d2',
                    value2: '#d81b60',
                    value3: '#388e3c'
                }[window.selectedCommonValuesBlob] || '#1d1d1d';
                
                // 같은 과목분류 내의 모든 노드 쌍을 연결
                for (let i = 0; i < nodeIds.length; i++) {
                    for (let j = i + 1; j < nodeIds.length; j++) {
                        subjectTypeEdges.push({
                            from: nodeIds[i],
                            to: nodeIds[j],
                            color: { color: groupColor, highlight: groupColor },
                            width: 2,
                            dashes: false,
                            arrows: { 
                                to: { enabled: true, scaleFactor: 0.35 },
                                from: { enabled: true, scaleFactor: 0.35 }
                            },
                            smooth: { type: 'cubicBezier', forceDirection: 'horizontal', roundness: 0.4 },
                            title: '같은 과목분류 연결',
                            zIndex: 10
                        });
                    }
                }
            }
        });
        
        // 🛡️ 드래그 중에는 엣지 add/remove/update를 수행하지 않음 (내부 상태 불일치 방지)
        if (!(typeof isDraggingGroup !== 'undefined' && isDraggingGroup)) {
            // 🛡️ 기존 엣지 데이터를 안전하게 가져오기
            let currentEdges = [];
            try {
                if (window.network && window.network.body && window.network.body.data && window.network.body.data.edges) {
                    currentEdges = window.network.body.data.edges.get();
                }
            } catch (error) {
                console.warn('엣지 데이터 가져오기 실패:', error);
                return;
            }

            // 과목분류 연결 엣지들을 기존 엣지에 추가하거나 업데이트
            const existingSubjectTypeEdgeIds = new Set();

            // 기존 과목분류 연결 엣지들 제거 (선택 해제 시)
            currentEdges.forEach(edge => {
                if (edge.title === '같은 과목분류 연결') {
                    existingSubjectTypeEdgeIds.add(edge.id);
                }
            });

            // 🛡️ 기존 과목분류 연결 엣지들 안전하게 제거
            if (existingSubjectTypeEdgeIds.size > 0) {
                try {
                    if (window.network && window.network.body && window.network.body.data && window.network.body.data.edges) {
                        window.network.body.data.edges.remove(Array.from(existingSubjectTypeEdgeIds));
                    }
                } catch (error) {
                    console.warn('기존 엣지 제거 실패:', error);
                }
            }

            // 🛡️ 새로운 과목분류 연결 엣지들 안전하게 추가
            if (window.selectedCommonValuesBlob && subjectTypeEdges.length > 0) {
                try {
                    if (window.network && window.network.body && window.network.body.data && window.network.body.data.edges) {
                        window.network.body.data.edges.add(subjectTypeEdges);
                    }
                } catch (error) {
                    console.warn('새로운 엣지 추가 실패:', error);
                }
            }

            // 나머지 엣지들을 원래 스타일로 복원
            const edgeUpdateArray = [];
            currentEdges.forEach(edge => {
                if (edge.title !== '같은 과목분류 연결') {
                    if (window.selectedCommonValuesBlob) {
                        // 그룹 선택 중일 때는 투명도 적용
                        edgeUpdateArray.push({
                            id: edge.id,
                            color: { 
                                color: edge.dashes ? 'rgba(158, 158, 158, 0.3)' : 'rgba(189, 189, 189, 0.3)',
                                highlight: edge.dashes ? 'rgba(158, 158, 158, 0.3)' : 'rgba(189, 189, 189, 0.3)',
                                hover: edge.dashes ? 'rgba(158, 158, 158, 0.3)' : 'rgba(189, 189, 189, 0.3)'
                            },
                            width: edge.dashes ? 1.5 : 3,
                            opacity: 0.3
                        });
                    } else {
                        // 그룹 선택 해제 시 원래 스타일로 완전 복원
                        edgeUpdateArray.push({
                            id: edge.id,
                            color: { 
                                color: edge.dashes ? '#9e9e9e' : '#bdbdbd',
                                highlight: edge.dashes ? '#9e9e9e' : '#bdbdbd',
                                hover: edge.dashes ? '#9e9e9e' : '#bdbdbd'
                            },
                            width: edge.dashes ? 1.5 : 3,
                            opacity: edge.dashes ? 0.5 : 1
                        });
                    }
                }
            });

            // 🛡️ 엣지 업데이트를 안전하게 수행
            if (edgeUpdateArray.length > 0) {
                try {
                    if (window.network && window.network.body && window.network.body.data && window.network.body.data.edges) {
                        window.network.body.data.edges.update(edgeUpdateArray);
                    }
                } catch (error) {
                    console.warn('엣지 업데이트 실패:', error);
                }
            }
        }
        
        // 🛡️ 노드 업데이트를 안전하게 수행
        currentNodes.forEach(currentNode => {
            // 노드 데이터 안전성 검증
            if (!currentNode || !currentNode.id) {
                console.warn('유효하지 않은 노드 데이터:', currentNode);
                return;
            }
            
            const nodeId = currentNode.id;
            let isInSelectedGroup = false;
            if (window.selectedCommonValuesBlob) {
                // 교과목 노드 확인
                if (valueCourseIds && valueCourseIds[window.selectedCommonValuesBlob]) {
                    isInSelectedGroup = valueCourseIds[window.selectedCommonValuesBlob].includes(nodeId);
                }
                
                // 비교과 노드 확인
                if (!isInSelectedGroup && nodeId.startsWith('extracurricular-')) {
                    const valueKey = window.selectedCommonValuesBlob;
                    
                    // extracurricular-valueX-idx 형식 확인
                    if (nodeId.startsWith(`extracurricular-${valueKey}-`)) {
                        isInSelectedGroup = true;
                    }
                    // extracurricular-block-valueX-idx 형식 확인
                    else if (nodeId.startsWith(`extracurricular-block-${valueKey}-`)) {
                        isInSelectedGroup = true;
                    }
                }
            }
            
            // 업데이트할 노드 객체 생성 (id는 필수)
            const updatedNode = { id: nodeId };
            
            if (window.selectedCommonValuesBlob && isInSelectedGroup) {
                // 하이라이트되는 노드의 테두리를 원래 색상으로 유지
                const originalBorderColor = currentNode.color ? currentNode.color.border : '#bdbdbd';
                
                // 하이라이트 스타일 적용 - 현재 노드의 색상 유지
                updatedNode.color = {
                    background: currentNode.color ? currentNode.color.background : '#f8f9fa',
                    border: originalBorderColor,
                    highlight: {
                        background: currentNode.color ? currentNode.color.background : '#f8f9fa',
                        border: originalBorderColor
                    }
                };
                updatedNode.borderWidth = 3; // 선택된 노드는 테두리 두껍게
                updatedNode.opacity = 1;
                // 🚨 vis-network 호환성을 위한 안전한 font 속성 설정
                updatedNode.font = {
                    color: '#020202ff',
                    size: (currentNode.font && currentNode.font.size) || 14,
                    face: (currentNode.font && currentNode.font.face) || 'arial',
                    background: (currentNode.font && currentNode.font.background) || 'none',
                    strokeWidth: (currentNode.font && currentNode.font.strokeWidth) || 0,
                    strokeColor: (currentNode.font && currentNode.font.strokeColor) || '#ffffff'
                };
            } else {
                // 선택되지 않은 노드는 원래 스타일로 복원
                let originalBorderColor = '#bdbdbd'; // 기본값
                
                // 선택 해제 시에만 원래 색상 찾기
                if (!window.selectedCommonValuesBlob) {
                    const { subjectTypeColors, categoryColors } = generateColorLegend();
                    // 노드의 과목 찾기
                    const course = courses.find(c => c.id === nodeId);
                    if (course) {
                        if (colorModeBySubjectType) {
                            originalBorderColor = {
                                '설계': '#9e9e9e',
                                '디지털': '#a1887f',
                                '역사': '#d84315',
                                '이론': '#00897b',
                                '도시': '#c2185b',
                                '사회': '#5e35b1',
                                '기술': '#ef6c00',
                                '실무': '#43a047',
                                '비교과': '#757575'
                            }[course.subjectType] || '#757575';
                        } else {
                            originalBorderColor = {
                                '교양': '#6c757d',
                                '건축적사고': '#1976d2',
                                '설계': '#c62828',
                                '기술': '#f57c00',
                                '실무': '#388e3c',
                                '기타': '#7b1fa2'
                            }[course.category] || '#6c757d';
                        }
                    } else if (nodeId.startsWith('extracurricular')) {
                        // 비교과 노드의 경우
                        originalBorderColor = colorModeBySubjectType ? '#757575' : '#7b1fa2';
                    }
                } else {
                    // 선택 중일 때는 현재 색상 유지
                    originalBorderColor = currentNode.color ? currentNode.color.border : '#bdbdbd';
                }
                
                updatedNode.color = {
                    background: currentNode.color ? currentNode.color.background : '#f8f9fa',
                    border: originalBorderColor,
                    highlight: {
                        background: currentNode.color ? currentNode.color.background : '#f8f9fa',
                        border: originalBorderColor
                    }
                };
                updatedNode.borderWidth = 2; // 기본 테두리 두께
                
                // 선택 해제 시 투명도도 복원
                if (!window.selectedCommonValuesBlob) {
                    updatedNode.opacity = 1;
                    // 🚨 vis-network 호환성을 위한 안전한 font 속성 설정
                    updatedNode.font = {
                        color: '#495057',
                        size: (currentNode.font && currentNode.font.size) || 14,
                        face: (currentNode.font && currentNode.font.face) || 'arial',
                        background: (currentNode.font && currentNode.font.background) || 'none',
                        strokeWidth: (currentNode.font && currentNode.font.strokeWidth) || 0,
                        strokeColor: (currentNode.font && currentNode.font.strokeColor) || '#ffffff'
                    };
                } else {
                    // 선택 중일 때는 투명하게
                    updatedNode.opacity = 0.3;
                    // 🚨 vis-network 호환성을 위한 안전한 font 속성 설정
                    updatedNode.font = {
                        color: 'rgba(73, 80, 87, 0.3)',
                        size: (currentNode.font && currentNode.font.size) || 14,
                        face: (currentNode.font && currentNode.font.face) || 'arial',
                        background: (currentNode.font && currentNode.font.background) || 'none',
                        strokeWidth: (currentNode.font && currentNode.font.strokeWidth) || 0,
                        strokeColor: (currentNode.font && currentNode.font.strokeColor) || '#ffffff'
                    };
                }
            }
            
            nodeUpdate.push(updatedNode);
        });
        
        // 🛡️ 노드 스타일만 update()로 안전하게 적용 (네트워크 전체 재생성/물리효과 X)
        if (nodeUpdate.length > 0) {
            try {
                if (window.network && window.network.body && window.network.body.data && window.network.body.data.nodes) {
                    // 🛡️ 노드 업데이트 데이터 최종 검증 및 정리
                    const sanitizedNodeUpdate = nodeUpdate.map(node => {
                        // 필수 속성 검증
                        if (!node || !node.id) {
                            console.warn('유효하지 않은 노드 업데이트 데이터 제거:', node);
                            return null;
                        }
                        
                        // 안전한 노드 객체 생성
                        const safeNode = { id: node.id };
                        
                        // color 속성 안전하게 복사
                        if (node.color && typeof node.color === 'object') {
                            safeNode.color = {};
                            if (node.color.background !== undefined) safeNode.color.background = node.color.background;
                            if (node.color.border !== undefined) safeNode.color.border = node.color.border;
                            if (node.color.highlight && typeof node.color.highlight === 'object') {
                                safeNode.color.highlight = {};
                                if (node.color.highlight.background !== undefined) safeNode.color.highlight.background = node.color.highlight.background;
                                if (node.color.highlight.border !== undefined) safeNode.color.highlight.border = node.color.highlight.border;
                            }
                        }
                        
                        // 기타 속성들 안전하게 복사
                        if (node.opacity !== undefined) safeNode.opacity = node.opacity;
                        if (node.borderWidth !== undefined) safeNode.borderWidth = node.borderWidth;
                        
                        // 🛡️ font 속성 완전 초기화 및 안전하게 복사
                        const defaultFont = {
                            color: '#343a40',
                            size: 14,
                            face: 'arial',
                            background: 'none',
                            strokeWidth: 0,
                            strokeColor: '#ffffff'
                        };
                        
                        if (node.font && typeof node.font === 'object') {
                            safeNode.font = {
                                color: node.font.color !== undefined ? node.font.color : defaultFont.color,
                                size: node.font.size !== undefined ? node.font.size : defaultFont.size,
                                face: node.font.face !== undefined ? node.font.face : defaultFont.face,
                                background: node.font.background !== undefined ? node.font.background : defaultFont.background,
                                strokeWidth: node.font.strokeWidth !== undefined ? node.font.strokeWidth : defaultFont.strokeWidth,
                                strokeColor: node.font.strokeColor !== undefined ? node.font.strokeColor : defaultFont.strokeColor
                            };
                        } else {
                            // font 속성이 없으면 기본값 사용
                            safeNode.font = { ...defaultFont };
                        }
                        
                        // font 속성 sanitize
                        safeNode.font = window.sanitizeVisNetworkFont(safeNode.font);
                        
                        return safeNode;
                    }).filter(node => node !== null); // null 값 제거
                    
                    if (sanitizedNodeUpdate.length > 0) {
                        window.network.body.data.nodes.update(sanitizedNodeUpdate);
                    }
                }
            } catch (error) {
                console.warn('노드 업데이트 실패:', error);
                // 🛡️ 오류 발생 시 네트워크 상태 재검증
                if (error.message && error.message.includes('Cannot read properties of undefined')) {
                    console.warn('네트워크 내부 상태 오류 감지. 네트워크 재초기화를 고려하세요.');
                }
            }
        }
    };
    // 마우스 노드 호버 효과 (연결된 요소 포함)
    let nodeHoverOriginalStyles = new Map();
    let edgeHoverOriginalStyles = new Map();
    
    network.on('hoverNode', function(params) {
        const hoveredNodeId = params.node;
        
        // VALUE 그룹이 선택된 상태면 노드 호버 효과 적용하지 않음
        if (window.selectedCommonValuesBlob) {
            return;
        }
        
        // 호버된 노드의 과목분류 찾기
        let hoveredSubjectType = null;
        const hoveredNode = network.body.data.nodes.get(hoveredNodeId);
        if (hoveredNode) {
            if (hoveredNodeId.startsWith('extracurricular-')) {
                hoveredSubjectType = '비교과';
            } else {
                const course = courses.find(c => c.courseName === hoveredNode.label);
                if (course) {
                    hoveredSubjectType = course.subjectType;
                }
            }
        }
        
        // 같은 과목분류의 모든 노드 찾기
        const sameSubjectTypeNodeIds = [];
        if (hoveredSubjectType) {
            const allNodesTemp = network.body.data.nodes.get();
            allNodesTemp.forEach(node => {
                if (node.id.startsWith('extracurricular-') && hoveredSubjectType === '비교과') {
                    sameSubjectTypeNodeIds.push(node.id);
                } else {
                    const course = courses.find(c => c.courseName === node.label);
                    if (course && course.subjectType === hoveredSubjectType) {
                        sameSubjectTypeNodeIds.push(node.id);
                    }
                }
            });
        }
        
        // 연결된 노드와 엣지 찾기
        const connectedNodeIds = network.getConnectedNodes(hoveredNodeId);
        let connectedEdgeIds = network.getConnectedEdges(hoveredNodeId);
        
        // 비교과 노드도 다른 과목 분류와 동일하게 처리
        // 실제 연결된 노드와 엣지만 하이라이트
        
        // 모든 노드와 엣지 가져오기
        const allNodes = network.body.data.nodes.get();
        const allEdges = network.body.data.edges.get();
        
        // 🔧 과목분류별 색상 정의 가져오기
        const { subjectTypeColors, categoryColors } = generateColorLegend();
        
        // 과목분류별 테두리 색상 (더 진한 색)
        const subjectTypeBorderColors = {
            '설계': '#9e9e9e',
            '디지털': '#a1887f', 
            '역사': '#ff8a65',
            '이론': '#4db6ac',
            '도시': '#f06292',
            '사회': '#7986cb',
            '기술': '#ffb74d',
            '실무': '#66bb6a',
            '비교과': '#8bc34a'
        };
        
        // 🔧 전역 sanitizeVisNetworkFont 함수 사용
        
        // 노드 업데이트 배열
        const nodeUpdateArray = [];
        
        allNodes.forEach(node => {
            // 원래 스타일 저장 (호버 전 상태)
            if (!nodeHoverOriginalStyles.has(node.id)) {
                nodeHoverOriginalStyles.set(node.id, {
                    opacity: node.opacity || 1,
                    font: node.font || { color: '#343a40', size: 14 },
                    color: node.color ? { ...node.color } : undefined,
                    borderWidth: node.borderWidth || 2
                });
            }
            
            if (node.id === hoveredNodeId) {
                // 호버된 노드 - 강한 하이라이트 (자동으로 chosen 스타일 적용됨)
                network.selectNodes([hoveredNodeId]);
            } else if (connectedNodeIds.includes(node.id) || sameSubjectTypeNodeIds.includes(node.id)) {
                // 🔧 연결된 노드의 과목 정보 가져오기 (비교과 노드 고려)
                let course = null;
                let fontColor = '#c60000ff'; // 기본값
                let borderColor = node.color ? node.color.border : '#bdbdbd';
                
                // 비교과 노드인지 확인
                if (node.id && node.id.startsWith('extracurricular-')) {
                    // 비교과 노드의 경우 비교과 분류 색상 사용
                    fontColor = subjectTypeBorderColors['비교과'] || '#8bc34a';
                    borderColor = subjectTypeBorderColors['비교과'] || '#8bc34a';
                } else {
                    // 일반 교과목 노드의 경우
                    course = courses.find(c => c.courseName === node.label);
                    if (course && course.subjectType) {
                        // 과목분류에 따른 폰트색과 테두리색 적용
                        fontColor = subjectTypeBorderColors[course.subjectType] || '#000000';
                        borderColor = subjectTypeBorderColors[course.subjectType] || borderColor;
                    }
                }
                
                // 연결된 노드 - 중간 하이라이트 (과목분류색 적용)
                nodeUpdateArray.push({
                    id: node.id,
                    opacity: 1.0,  // 더 선명하게 (0.8에서 0.9로 변경)
                    borderWidth: 3,  // 테두리 더 두껍게
                    color: {
                        background: node.color ? node.color.background : '#f8f9fa',
                        border: borderColor,
                        highlight: {
                            background: node.color ? node.color.background : '#f8f9fa',
                            border: borderColor
                        }
                    },
                    font: window.sanitizeVisNetworkFont({
                        ...window.sanitizeVisNetworkFont(node.font),
                        color: fontColor // 🔧 과목분류색으로 변경
                    })
                });
            } else {
                // 나머지 노드 - 흐리게 (배경색은 유지, 투명도만 조정)
                nodeUpdateArray.push({
                    id: node.id,
                    opacity: 0.3,  // 더 흐리게 (0.5에서 0.3으로 변경)
                    color: {
                        background: node.color ? node.color.background : '#f8f9fa',
                        border: node.color ? node.color.border : '#bdbdbd',
                        highlight: {
                            background: node.color ? node.color.background : '#f8f9fa',
                            border: node.color ? node.color.border : '#bdbdbd'
                        }
                    },
                    font: window.sanitizeVisNetworkFont({
                        ...window.sanitizeVisNetworkFont(node.font),
                        color: 'rgba(73, 80, 87, 0.2)'  // 폰트도 더 흐리게
                    })
                });
            }
        });
        
        // 엣지 업데이트 배열
        const edgeUpdateArray = [];
        
        // 같은 과목분류 노드들 간의 임시 엣지 생성 (수축 효과)
        const tempEdges = [];
        if (sameSubjectTypeNodeIds.length > 1) {
            const edgeColor = subjectTypeBorderColors[hoveredSubjectType] || '#666666';
            
            // 모든 같은 과목분류 노드 쌍을 연결
            for (let i = 0; i < sameSubjectTypeNodeIds.length; i++) {
                for (let j = i + 1; j < sameSubjectTypeNodeIds.length; j++) {
                    const tempEdgeId = `temp-hover-${sameSubjectTypeNodeIds[i]}-${sameSubjectTypeNodeIds[j]}`;
                    tempEdges.push({
                        id: tempEdgeId,
                        from: sameSubjectTypeNodeIds[i],
                        to: sameSubjectTypeNodeIds[j],
                        hidden: true,  // 엣지를 보이지 않게 설정
                        physics: true,  // 물리 효과는 활성화
                        length: 200,  // 엣지 길이를 늘려서 힘을 줄임
                        temporary: true  // 임시 엣지 표시
                    });
                }
            }
            
            // 임시 엣지 추가
            try {
                network.body.data.edges.add(tempEdges);
                // 나중에 제거할 수 있도록 저장
                network.tempHoverEdges = tempEdges.map(e => e.id);
            } catch (error) {
                console.warn('임시 엣지 추가 실패:', error);
            }
        }
        
        allEdges.forEach(edge => {
            // 원래 스타일 저장
            if (!edgeHoverOriginalStyles.has(edge.id)) {
                edgeHoverOriginalStyles.set(edge.id, {
                    color: edge.color || { color: '#bdbdbd', highlight: '#bdbdbd' },
                    width: edge.width || 1
                });
            }
            
            if (connectedEdgeIds.includes(edge.id)) {
                // 🔧 연결된 엣지의 색상을 호버된 노드의 과목분류색으로 설정
                const hoveredNode = allNodes.find(n => n.id === hoveredNodeId);
                let hoveredCourse = null;
                let edgeColor = '#666666'; // 기본값
                
                if (hoveredNode) {
                    // 🔧 비교과 노드 처리
                    if (hoveredNode.id && hoveredNode.id.toString().startsWith('extracurricular-')) {
                        edgeColor = '#28a745'; // 비교과용 고정 색상
                    } else {
                        hoveredCourse = courses.find(c => c.courseName === hoveredNode.label);
                        if (hoveredCourse && hoveredCourse.subjectType) {
                            edgeColor = subjectTypeBorderColors[hoveredCourse.subjectType] || '#666666';
                        }
                    }
                }
                
                // 연결된 엣지 - 과목분류색으로 하이라이트
                edgeUpdateArray.push({
                    id: edge.id,
                    color: {
                        color: edgeColor,
                        highlight: edgeColor,
                        hover: edgeColor
                    },
                    width: 3 // 두께도 증가
                });
            } else {
                // 나머지 엣지 - 흐리게
                edgeUpdateArray.push({
                    id: edge.id,
                    color: {
                        color: 'rgba(189, 189, 189, 0.2)',
                        highlight: 'rgba(189, 189, 189, 0.2)',
                        hover: 'rgba(189, 189, 189, 0.2)'
                    },
                    width: 2
                });
            }
        });
        
        // 🔧 vis-network 호환성을 위한 안전한 업데이트 적용
        if (nodeUpdateArray.length > 0) {
            try {
                // 🛡️ 모든 노드의 font 속성 사전 처리
                const sanitizedArray = nodeUpdateArray.map(nodeUpdate => {
                    const safeNode = { ...nodeUpdate };
                    
                    // font 속성 완전 초기화
                    if (!safeNode.font || typeof safeNode.font !== 'object') {
                        safeNode.font = {};
                    }
                    
                    safeNode.font = window.sanitizeVisNetworkFont(safeNode.font);
                    return safeNode;
                });
                
                network.body.data.nodes.update(sanitizedArray);
            } catch (error) {
                console.warn('노드 업데이트 중 오류 발생:', error);
                // 개별적으로 업데이트 시도
                nodeUpdateArray.forEach(nodeUpdate => {
                    try {
                        const safeNode = { ...nodeUpdate };
                        safeNode.font = window.sanitizeVisNetworkFont(nodeUpdate.font || {});
                        network.body.data.nodes.update([safeNode]);
                    } catch (e) {
                        console.warn(`노드 ${nodeUpdate.id} 업데이트 실패:`, e);
                    }
                });
            }
        }
        if (edgeUpdateArray.length > 0) {
            try {
                network.body.data.edges.update(edgeUpdateArray);
            } catch (error) {
                console.warn('엣지 업데이트 중 오류 발생:', error);
            }
        }
        
        document.body.style.cursor = 'pointer';
    });

    network.on('blurNode', function(params) {
        // VALUE 그룹이 선택된 상태면 blur 효과 적용하지 않음
        if (window.selectedCommonValuesBlob) {
            return;
        }
        
        // 임시 호버 엣지 제거
        if (network.tempHoverEdges && network.tempHoverEdges.length > 0) {
            try {
                network.body.data.edges.remove(network.tempHoverEdges);
                network.tempHoverEdges = [];
            } catch (error) {
                console.warn('임시 엣지 제거 실패:', error);
            }
        }
        
        // 지속성 모드가 아닐 때만 선택 해제
        if (!window.splineSelectionPersistent) {
            try {
                // unselectAll 호출
                network.unselectAll();
            } catch (error) {
                // unselectAll 오류 무시 - vis-network 내부 처리에 맡김
            }
        }
        
        // 노드 원래 상태로 복원
        const nodeRestoreArray = [];
        nodeHoverOriginalStyles.forEach((originalStyle, nodeId) => {
            const restoreData = {
                id: nodeId,
                opacity: originalStyle.opacity,
                font: originalStyle.font,
                borderWidth: originalStyle.borderWidth || 2 // 원래 테두리 두께로 복원
            };
            
            if (originalStyle.color) {
                restoreData.color = originalStyle.color; // 원래 배경색 복원
            }
            
            nodeRestoreArray.push(restoreData);
        });
        
        if (nodeRestoreArray.length > 0) {
            network.body.data.nodes.update(nodeRestoreArray);
        }
        
        // 엣지 원래 상태로 복원
        const edgeRestoreArray = [];
        edgeHoverOriginalStyles.forEach((originalStyle, edgeId) => {
            edgeRestoreArray.push({
                id: edgeId,
                color: originalStyle.color,
                width: originalStyle.width
            });
        });
        
        if (edgeRestoreArray.length > 0) {
            network.body.data.edges.update(edgeRestoreArray);
        }
        
        // 저장된 스타일 초기화
        nodeHoverOriginalStyles.clear();
        edgeHoverOriginalStyles.clear();
        
        document.body.style.cursor = 'default';
    });

    // 엣지(화살표) 위에 마우스 올릴 때 해당 yearSemester의 모든 노드 하이라이트
    let edgeHoverOriginalEdgeStyles = new Map();
          let edgeHoverOriginalNodeStyles = new Map();
      
      network.on('hoverEdge', function(params) {
        const edgeId = params.edge;
        const edge = network.body.data.edges.get(edgeId);
          if (edge && edge.title) {
              const highlightNodeIds = [];
            const dimNodeIds = [];
            const nodeUpdateArray = [];
            const tempEdges = [];  // 임시 엣지를 저장할 배열
            
            // 현재 네트워크의 모든 노드 가져오기
            const allCurrentNodes = network.body.data.nodes.get();
            
            // 비교과 엣지인 경우 특별 처리
            if (edge.isExtracurricular) {
                // 비교과 노드들을 모두 찾기
                const extracurricularNodeIds = [];
                allCurrentNodes.forEach(node => {
                    if (node.id && node.id.toString().startsWith('extracurricular-')) {
                        extracurricularNodeIds.push(node.id);
                    }
                });
                
                // 비교과 노드들 간의 임시 엣지 생성 (수축 효과)
                if (extracurricularNodeIds.length > 1) {
                    for (let i = 0; i < extracurricularNodeIds.length; i++) {
                        for (let j = i + 1; j < extracurricularNodeIds.length; j++) {
                            const tempEdgeId = `temp-edge-hover-${extracurricularNodeIds[i]}-${extracurricularNodeIds[j]}`;
                            tempEdges.push({
                                id: tempEdgeId,
                                from: extracurricularNodeIds[i],
                                to: extracurricularNodeIds[j],
                                hidden: true,  // 엣지를 보이지 않게 설정
                                physics: true,  // 물리 효과는 활성화
                                length: 200,  // 엣지 길이를 늘려서 힘을 줄임
                                temporary: true
                            });
                        }
                    }
                    
                    // 임시 엣지 추가
                    try {
                        network.body.data.edges.add(tempEdges);
                        network.tempEdgeHoverEdges = tempEdges.map(e => e.id);
                    } catch (error) {
                        console.warn('비교과 임시 엣지 추가 실패:', error);
                    }
                }
                
                // 비교과 엣지: 비교과 노드들만 하이라이트
                allCurrentNodes.forEach(currentNode => {
                    // 원래 스타일 저장 (처음 호버 시에만)
                    if (!edgeHoverOriginalNodeStyles.has(currentNode.id)) {
                        edgeHoverOriginalNodeStyles.set(currentNode.id, {
                            opacity: currentNode.opacity || 1,
                            font: currentNode.font ? { ...currentNode.font } : { color: '#495057', size: 14 },
                            color: currentNode.color ? { ...currentNode.color } : undefined,
                            borderWidth: currentNode.borderWidth || 2
                        });
                    }
                    
                    // 비교과 노드인지 확인
                    if (currentNode.id && currentNode.id.toString().startsWith('extracurricular-')) {
                        // 비교과 노드 하이라이트 (다른 분야와 동일하게 배경색 변경)
                        highlightNodeIds.push(currentNode.id);
                        nodeUpdateArray.push({
                            id: currentNode.id,
                            opacity: 1,
                            borderWidth: 4,
                            color: {
                                background: '#8bc34a',  // 비교과 테마 컬러로 배경 변경
                                border: '#8bc34a',  // 비교과 테두리 색
                                highlight: {
                                    background: '#8bc34a',
                                    border: '#8bc34a'
                                }
                            },
                            font: {
                                color: '#ffffff',  // 흰색 폰트 (다른 분야와 동일)
                                size: (currentNode.font && currentNode.font.size) || 14,
                                face: (currentNode.font && currentNode.font.face) || 'arial'
                            }
                        });
                    } else {
                        // 비교과가 아닌 노드는 희미하게
                        dimNodeIds.push(currentNode.id);
                        nodeUpdateArray.push({
                            id: currentNode.id,
                            opacity: 0.3,
                            font: {
                                color: 'rgba(73, 80, 87, 0.3)',
                                size: (currentNode.font && currentNode.font.size) || 14,
                                face: (currentNode.font && currentNode.font.face) || 'arial'
                            },
                            color: {
                                background: currentNode.color ? currentNode.color.background : '#f8f9fa',
                                border: currentNode.color ? currentNode.color.border : '#bdbdbd',
                                highlight: {
                                    background: currentNode.color ? currentNode.color.background : '#f8f9fa',
                                    border: currentNode.color ? currentNode.color.border : '#bdbdbd'
                                }
                            }
                        });
                    }
                });
                
                // 비교과 엣지들도 하이라이트
                const allEdges = network.body.data.edges.get();
                const edgeUpdateArray = [];
                
                allEdges.forEach(e => {
                    if (!edgeHoverOriginalEdgeStyles.has(e.id)) {
                        edgeHoverOriginalEdgeStyles.set(e.id, {
                            color: e.color || { color: '#bdbdbd', highlight: '#bdbdbd' },
                            width: e.width || 1,
                            dashes: e.dashes || false
                        });
                    }
                    
                    if (e.isExtracurricular || e.id === edge.id) {
                        // 비교과 엣지 또는 호버된 엣지 자체 하이라이트
                        edgeUpdateArray.push({
                            id: e.id,
                            color: { 
                                color: '#8bc34a', 
                                highlight: '#8bc34a',
                                hover: '#8bc34a'
                            },
                            width: 2.5,
                            dashes: true
                        });
                    } else {
                        // 다른 엣지들은 투명도 적용
                        edgeUpdateArray.push({
                            id: e.id,
                            color: { 
                                color: 'rgba(189, 189, 189, 0.2)', 
                                highlight: 'rgba(189, 189, 189, 0.2)',
                                hover: 'rgba(189, 189, 189, 0.2)'
                            },
                            width: 1
                        });
                    }
                });
                
                // 노드와 엣지 업데이트 적용
                if (nodeUpdateArray.length > 0) {
                    network.body.data.nodes.update(nodeUpdateArray);
                }
                if (edgeUpdateArray.length > 0) {
                    network.body.data.edges.update(edgeUpdateArray);
                }
            } else if (edge.dashes === true) {
                // 점선 엣지: 과목분류 기반 하이라이트
                // title에서 과목분류 추출 (예: "설계 - VALUE1 to VALUE2" 또는 단순히 "설계")
                let subjectType;
                const subjectTypeMatch = edge.title.match(/^([^\-]+)\s*-/);
                if (subjectTypeMatch) {
                    subjectType = subjectTypeMatch[1].trim();
                } else {
                    // 하이픈이 없으면 전체 title을 과목분류로 사용
                    subjectType = edge.title.trim();
                }
                
                if (subjectType) {
                    // 같은 과목분류를 가진 모든 노드 ID 수집
                    const sameSubjectTypeNodeIds = [];
                    allCurrentNodes.forEach(node => {
                        const course = courses.find(c => c.id === node.id);
                        if (course && course.subjectType === subjectType) {
                            sameSubjectTypeNodeIds.push(node.id);
                        }
                    });
                    
                    // 같은 과목분류 노드들 간의 임시 엣지 생성 (수축 효과)
                    if (sameSubjectTypeNodeIds.length > 1) {
                        const subjectTypeColors = {
                            '설계': '#9e9e9e',
                            '디지털': '#a1887f',
                            '역사': '#d84315',
                            '이론': '#00897b',
                            '도시': '#c2185b',
                            '사회': '#5e35b1',
                            '기술': '#ef6c00',
                            '실무': '#43a047',
                            '비교과': '#757575'
                        };
                        const edgeColor = subjectTypeColors[subjectType] || '#666666';
                        
                        for (let i = 0; i < sameSubjectTypeNodeIds.length; i++) {
                            for (let j = i + 1; j < sameSubjectTypeNodeIds.length; j++) {
                                const tempEdgeId = `temp-edge-hover-${sameSubjectTypeNodeIds[i]}-${sameSubjectTypeNodeIds[j]}`;
                                tempEdges.push({
                                    id: tempEdgeId,
                                    from: sameSubjectTypeNodeIds[i],
                                    to: sameSubjectTypeNodeIds[j],
                                    hidden: true,  // 엣지를 보이지 않게 설정
                                    physics: true,  // 물리 효과는 활성화
                                    length: 200,  // 엣지 길이를 늘려서 힘을 줄임
                                    temporary: true
                                });
                            }
                        }
                        
                        // 임시 엣지 추가
                        try {
                            network.body.data.edges.add(tempEdges);
                            network.tempEdgeHoverEdges = tempEdges.map(e => e.id);
                        } catch (error) {
                            console.warn('과목분류 임시 엣지 추가 실패:', error);
                        }
                    }
                    
                    // 같은 과목분류를 가진 모든 노드 찾기
            allCurrentNodes.forEach(currentNode => {
                        // 원래 스타일 저장 (처음 호버 시에만)
                        if (!edgeHoverOriginalNodeStyles.has(currentNode.id)) {
                            edgeHoverOriginalNodeStyles.set(currentNode.id, {
                                opacity: currentNode.opacity || 1,
                                // 🚨 vis-network 호환성을 위한 안전한 font 속성 복사
                        font: currentNode.font ? {
                            color: currentNode.font.color || '#495057',
                            size: currentNode.font.size || 14,
                            face: currentNode.font.face || 'arial',
                            background: currentNode.font.background || 'none',
                            strokeWidth: currentNode.font.strokeWidth || 0,
                            strokeColor: currentNode.font.strokeColor || '#ffffff'
                        } : {
                            color: '#495057',
                            size: 14,
                            face: 'arial',
                            background: 'none',
                            strokeWidth: 0,
                            strokeColor: '#ffffff'
                        },
                                color: currentNode.color ? { ...currentNode.color } : undefined,
                                borderWidth: currentNode.borderWidth || 2
                            });
                        } else {
                        }
                        
                        const course = courses.find(c => c.id === currentNode.id);
                        if (course && course.subjectType === subjectType) {
                            highlightNodeIds.push(currentNode.id);
                        } else {
                            dimNodeIds.push(currentNode.id);
                            // 디밍할 노드 업데이트 배열에 추가
                            nodeUpdateArray.push({
                                id: currentNode.id,
                                opacity: 0.3,  // 더 강한 투명도 적용
                                // 🚨 vis-network 호환성을 위한 안전한 font 속성 설정
                                font: {
                                    color: 'rgba(73, 80, 87, 0.3)',
                                    size: (currentNode.font && currentNode.font.size) || 14,
                                    face: (currentNode.font && currentNode.font.face) || 'arial',
                                    background: (currentNode.font && currentNode.font.background) || 'none',
                                    strokeWidth: (currentNode.font && currentNode.font.strokeWidth) || 0,
                                    strokeColor: (currentNode.font && currentNode.font.strokeColor) || '#ffffff'
                                },
                                color: {
                                    background: currentNode.color ? currentNode.color.background : '#f8f9fa',
                                    border: currentNode.color ? currentNode.color.border : '#bdbdbd',
                                    highlight: {
                                        background: currentNode.color ? currentNode.color.background : '#f8f9fa',
                                        border: currentNode.color ? currentNode.color.border : '#bdbdbd'
                                    }
                                }
                            });
                        }
                    });
                    
                    // 하이라이트할 노드들도 업데이트 배열에 추가 (교과목 테마 컬러로 하이라이트)
                    highlightNodeIds.forEach(nodeId => {
                        const currentNode = network.body.data.nodes.get(nodeId);
                        
                        // 과목분류별 테마 색상 가져오기
                                const subjectTypeColors = {
                                    '설계': '#9e9e9e',
                                    '디지털': '#a1887f',
                                    '역사': '#d84315',
                                    '이론': '#00897b',
                                    '도시': '#c2185b',
                                    '사회': '#5e35b1',
                                    '기술': '#ef6c00',
                                    '실무': '#43a047',
                                    '비교과': '#757575'
                                };
                        
                        const course = courses.find(c => c.id === nodeId);
                        const themeColor = course && subjectTypeColors[course.subjectType] ? subjectTypeColors[course.subjectType] : '#2e7d32';
                        
                        nodeUpdateArray.push({
                            id: nodeId,
                            opacity: 1,
                            borderWidth: 4, // 더 두꺼운 테두리
                            color: {
                                background: themeColor, // 교과목 테마 컬러로 배경 변경
                                border: themeColor, // 교과목 테마 컬러로 테두리 변경
                                highlight: {
                                    background: themeColor,
                                    border: themeColor
                                }
                            },
                            // 🚨 vis-network 호환성을 위한 안전한 font 속성 설정
                            font: {
                                color: '#ffffff',
                                size: (currentNode.font && currentNode.font.size) || 14,
                                face: (currentNode.font && currentNode.font.face) || 'arial',
                                background: (currentNode.font && currentNode.font.background) || 'none',
                                strokeWidth: (currentNode.font && currentNode.font.strokeWidth) || 0,
                                strokeColor: (currentNode.font && currentNode.font.strokeColor) || '#ffffff'
                            }
                        });
                    });
                    
                    // 모든 엣지들 처리
                    const allEdges = network.body.data.edges.get();
                    const edgeUpdateArray = [];
                    
                    allEdges.forEach(e => {
                        // 원래 스타일 저장 (처음 호버 시에만)
                        if (!edgeHoverOriginalEdgeStyles.has(e.id)) {
                            edgeHoverOriginalEdgeStyles.set(e.id, {
                                color: e.color || { color: '#bdbdbd', highlight: '#bdbdbd' },
                                width: e.width || 1,
                                dashes: e.dashes || false
                            });
                        } else {
                        }
                        
                        // 같은 과목분류의 점선 엣지인지 확인
                        if (e.dashes === true && e.title && e.title.includes(subjectType)) {
                            // 과목분류별 테마 색상 가져오기
                                const subjectTypeColors = {
                                    '설계': '#9e9e9e',
                                    '디지털': '#a1887f',
                                    '역사': '#d84315',
                                    '이론': '#00897b',
                                    '도시': '#c2185b',
                                    '사회': '#5e35b1',
                                    '기술': '#ef6c00',
                                    '실무': '#43a047',
                                    '비교과': '#757575'
                                };
                            
                            const themeColor = subjectTypeColors[subjectType] || '#2e7d32';
                            
                            // 같은 과목분류의 점선들은 과목분류 테마색으로 하이라이트
                            edgeUpdateArray.push({
                                id: e.id,
                                color: { 
                                    color: themeColor, 
                                    highlight: themeColor,
                                    hover: themeColor
                                },
                                width: 2.5,
                                dashes: true
                            });
                        } else {
                            // 다른 엣지들은 투명도 적용
                            edgeUpdateArray.push({
                                id: e.id,
                                color: { 
                                    color: 'rgba(189, 189, 189, 0.2)', 
                                    highlight: 'rgba(189, 189, 189, 0.2)',
                                    hover: 'rgba(189, 189, 189, 0.2)'
                                },
                                width: 1
                            });
                        }
                    });
                    
                    // 🔧 안전한 배치 업데이트
                    if (edgeUpdateArray.length > 0) {
                        try {
                            network.body.data.edges.update(edgeUpdateArray);
                        } catch (error) {
                            console.warn('엣지 배치 업데이트 중 오류:', error);
                        }
                    }
                    
                    // 노드 업데이트 적용
                    if (nodeUpdateArray.length > 0) {
                        try {
                            // 🛡️ font 속성 사전 처리
                            const sanitizedNodes = nodeUpdateArray.map(node => {
                                const safeNode = { ...node };
                                safeNode.font = window.sanitizeVisNetworkFont(node.font || {});
                                return safeNode;
                            });
                            network.body.data.nodes.update(sanitizedNodes);
                        } catch (error) {
                            console.warn('노드 배치 업데이트 중 오류:', error);
                            // 개별 업데이트 시도
                            nodeUpdateArray.forEach(nodeUpdate => {
                                try {
                                    if (nodeUpdate.font) {
                                        nodeUpdate.font = window.sanitizeVisNetworkFont(nodeUpdate.font);
                                    }
                                    network.body.data.nodes.update([nodeUpdate]);
                                } catch (e) {
                                    console.warn(`노드 ${nodeUpdate.id} 배치 업데이트 실패:`, e);
                                }
                            });
                        }
                    }
                }
            } else {
                // 기존 yearSemester 엣지 처리
                const yearSemester = edge.title;
                
                // 모든 노드의 원래 상태 저장 및 업데이트 준비
                allCurrentNodes.forEach(currentNode => {
                // 원래 스타일 저장 (처음 호버 시에만)
                if (!edgeHoverOriginalNodeStyles.has(currentNode.id)) {
                    edgeHoverOriginalNodeStyles.set(currentNode.id, {
                        opacity: currentNode.opacity || 1,
                        // 🚨 vis-network 호환성을 위한 안전한 font 속성 복사
                        font: currentNode.font ? {
                            color: currentNode.font.color || '#495057',
                            size: currentNode.font.size || 14,
                            face: currentNode.font.face || 'arial',
                            background: currentNode.font.background || 'none',
                            strokeWidth: currentNode.font.strokeWidth || 0,
                            strokeColor: currentNode.font.strokeColor || '#ffffff'
                        } : {
                            color: '#495057',
                            size: 14,
                            face: 'arial',
                            background: 'none',
                            strokeWidth: 0,
                            strokeColor: '#ffffff'
                        },
                        color: currentNode.color ? { ...currentNode.color } : undefined
                    });
                }
                
                const course = courses.find(c => c.id === currentNode.id);
                if (course && course.yearSemester === yearSemester) {
                    highlightNodeIds.push(currentNode.id);
                } else {
                    dimNodeIds.push(currentNode.id);
                    // 디밍할 노드 업데이트 배열에 추가
                    nodeUpdateArray.push({
                        id: currentNode.id,
                        opacity: 0.3,  // 더 강한 투명도 적용
                        // 🚨 vis-network 호환성을 위한 안전한 font 속성 설정
                        font: {
                            color: 'rgba(73, 80, 87, 0.3)',
                            size: (currentNode.font && currentNode.font.size) || 14,
                            face: (currentNode.font && currentNode.font.face) || 'arial',
                            background: (currentNode.font && currentNode.font.background) || 'none',
                            strokeWidth: (currentNode.font && currentNode.font.strokeWidth) || 0,
                            strokeColor: (currentNode.font && currentNode.font.strokeColor) || '#ffffff'
                        },
                        color: {
                            background: currentNode.color ? currentNode.color.background : '#f8f9fa',
                            border: currentNode.color ? currentNode.color.border : '#bdbdbd',
                            highlight: {
                                background: currentNode.color ? currentNode.color.background : '#f8f9fa',
                                border: currentNode.color ? currentNode.color.border : '#bdbdbd'
                            }
                        }
                    });
                }
            });
            
            // 하이라이트할 노드들도 업데이트 배열에 추가 (색상 체계 유지)
            highlightNodeIds.forEach(nodeId => {
                const currentNode = network.body.data.nodes.get(nodeId);
                nodeUpdateArray.push({
                    id: nodeId,
                    opacity: 1,
                    borderWidth: 3,
                    color: {
                        background: currentNode.color ? currentNode.color.background : '#f8f9fa',
                            border: currentNode.color ? currentNode.color.border : '#bdbdbd',
                        highlight: {
                            background: currentNode.color ? currentNode.color.background : '#f8f9fa',
                                border: currentNode.color ? currentNode.color.border : '#bdbdbd'
                        }
                    },
                    // 🚨 vis-network 호환성을 위한 안전한 font 속성 설정
                    font: {
                        color: '#000000ff',
                        size: (currentNode.font && currentNode.font.size) || 14,
                        face: (currentNode.font && currentNode.font.face) || 'arial',
                        background: (currentNode.font && currentNode.font.background) || 'none',
                        strokeWidth: (currentNode.font && currentNode.font.strokeWidth) || 0,
                        strokeColor: (currentNode.font && currentNode.font.strokeColor) || '#ffffff'
                    }
                });
            });
            
            // 모든 엣지들 처리
            const allEdges = network.body.data.edges.get();
            const edgeUpdateArray = [];
            
            allEdges.forEach(e => {
                // 원래 스타일 저장 (처음 호버 시에만)
                if (!edgeHoverOriginalEdgeStyles.has(e.id)) {
                    edgeHoverOriginalEdgeStyles.set(e.id, {
                        color: e.color || { color: '#bdbdbd', highlight: '#bdbdbd' },
                        width: e.width || 1
                    });
                }
                
                // 엣지의 title이 같은 yearSemester인지 확인
                if (e.title === yearSemester) {
                    // 같은 학년학기의 모든 엣지는 검은색으로
                    edgeUpdateArray.push({
                        id: e.id,
                        color: { 
                            color: '#525252ff', 
                            highlight: '#313131ff',
                            hover: '#333333ff'
                        },
                        width: 2
                    });
                } else {
                    // 다른 엣지들은 투명도 적용
                    edgeUpdateArray.push({
                        id: e.id,
                        color: { 
                            color: 'rgba(189, 189, 189, 0.2)', 
                            highlight: 'rgba(189, 189, 189, 0.2)',
                            hover: 'rgba(189, 189, 189, 0.2)'
                        },
                        width: 1
                    });
                }
            });
            
            // 배치로 업데이트
            network.body.data.edges.update(edgeUpdateArray);
            }
            
            // 모든 노드들 업데이트 (배치 처리)
            if (nodeUpdateArray.length > 0) {
                network.body.data.nodes.update(nodeUpdateArray);
            }
        }
        document.body.style.cursor = 'pointer';
    });

          network.on('blurEdge', function(params) {
          // 임시 엣지 호버 엣지 제거
          if (network.tempEdgeHoverEdges && network.tempEdgeHoverEdges.length > 0) {
              try {
                  network.body.data.edges.remove(network.tempEdgeHoverEdges);
                  network.tempEdgeHoverEdges = [];
              } catch (error) {
                  console.warn('임시 엣지 제거 실패:', error);
              }
          }
          
          // 지속성 모드가 아닐 때만 선택 해제
          if (!window.splineSelectionPersistent) {
              try {
                  // 🛡️ unselectAll 전에 font 속성 검증
                  if (network && network.body && network.body.data) {
                      window.validateAndFixNetworkFonts(network);
                  }
                  network.unselectAll();
              } catch (error) {
                  // 대안: 선택된 노드만 직접 해제
                  try {
                      if (network.body && network.body.selectionHandler) {
                          network.body.selectionHandler.unselectAll();
                      }
                  } catch (fallbackError) {
                      console.warn('blurEdge 대안 선택 해제도 실패:', fallbackError);
                  }
              }
          }
        
        // 모든 노드 원래 상태로 복원
        const nodeRestoreArray = [];
        edgeHoverOriginalNodeStyles.forEach((originalStyle, nodeId) => {
            const restoreData = {
                id: nodeId,
                opacity: originalStyle.opacity,
                font: originalStyle.font
            };
            
            // color 속성이 있으면 추가
            if (originalStyle.color) {
                restoreData.color = originalStyle.color;
            }
            
            // borderWidth 속성이 있으면 추가
            if (originalStyle.borderWidth !== undefined) {
                restoreData.borderWidth = originalStyle.borderWidth;
            }
            
            nodeRestoreArray.push(restoreData);
        });
        
        if (nodeRestoreArray.length > 0) {
            network.body.data.nodes.update(nodeRestoreArray);
        }
        
        // 모든 엣지 원래 상태로 복원
        const edgeRestoreArray = [];
        edgeHoverOriginalEdgeStyles.forEach((originalStyle, edgeId) => {
            const restoreData = {
                id: edgeId,
                color: originalStyle.color,
                width: originalStyle.width
            };
            
            // dashes 속성이 있으면 추가
            if (originalStyle.dashes !== undefined) {
                restoreData.dashes = originalStyle.dashes;
            }
            
            edgeRestoreArray.push(restoreData);
        });
        
        if (edgeRestoreArray.length > 0) {
            network.body.data.edges.update(edgeRestoreArray);
        }
        
        // 저장된 원래 스타일 초기화
        edgeHoverOriginalNodeStyles.clear();
        edgeHoverOriginalEdgeStyles.clear();
        document.body.style.cursor = 'default';
    });
    
    // 🛡️ window.network에 안전하게 할당하여 전역에서 접근 가능하게 함
    if (network && network.body && network.body.data) {
        window.network = network;
        
            // 🛡️ 네트워크 상태 주기적 검증 시스템
    window.networkHealthCheck = setInterval(() => {
        if (!window.network || !window.network.body || !window.network.body.data) {
            console.warn('네트워크 객체 상태가 손상되었습니다. 재초기화가 필요할 수 있습니다.');
            clearInterval(window.networkHealthCheck);
        } else {
            // 🛡️ 네트워크 내부 상태 추가 검증
            try {
                const nodeCount = window.network.body.data.nodes.length;
                const edgeCount = window.network.body.data.edges.length;
                
                // 노드 데이터 무결성 검증
                const nodes = window.network.body.data.nodes.get();
                const validNodes = nodes.filter(node => node && node.id);
                
                if (validNodes.length !== nodeCount) {
                    console.warn(`네트워크 노드 데이터 무결성 문제: ${validNodes.length}/${nodeCount}개 유효한 노드`);
                }
            } catch (error) {
                console.warn('네트워크 상태 검증 중 오류 발생:', error);
            }
        }
    }, 10000); // 10초마다 검증
    } else {
        console.error('네트워크 객체가 올바르게 초기화되지 않았습니다.');
    }
    
    // Value 컬럼 이벤트 시스템 설정 (네트워크 생성 후)
    setTimeout(() => {
        setupValueColumnEvents();
    }, 200);
    
    // 🌟 인터랙티브 레전드 생성 (공통가치대응 탭에서만)
    createInteractiveLegend();
}
// ... existing code ...

// 공통가치대응 탭 활성화 시 네트워크 그래프 렌더링
const originalShowTab = window.showTab;
window.showTab = function(tabName, event) {
    originalShowTab.apply(this, arguments);
    if (tabName === 'commonValues') {
        renderCommonValuesNetworkGraph();
    } else {
        const container = document.getElementById('commonValuesNetworkGraph');
        if (container) container.style.display = 'none';
    }
};
// ... existing code ...
    
    // 과목분류별 행 정의 (미분류 제외)
    const subjectTypes = [
        '설계', '디지털', '역사', '이론', '도시', '사회', '기술', '실무', '비교과'
    ];

    subjectTypes.forEach(subjectType => {
        // 전공필수 (교과목 블럭)


        // 비교과인 경우 2~5열 병합 처리
        if (subjectType === '비교과') {
            // 전공필수 셀을 병합된 셀로 사용
            const tdRequired = document.getElementById(`commonValues-cell-${subjectType}-필수`);
            if (tdRequired) {
                tdRequired.innerHTML = '';
                tdRequired.colSpan = 4; // 2~5열 병합
                tdRequired.style.textAlign = 'left';
                tdRequired.style.backgroundColor = '#f8f9fa';
                
                if (isEditModeCommonValues) {
                    // 수정모드에서도 블럭으로 표시, 클릭 시에만 편집 가능
                    tdRequired.style.cursor = 'pointer';
                    tdRequired.style.padding = '4px';
                    
                    const wrap = document.createElement('div');
                    wrap.className = 'block-wrap';
                    wrap.style.justifyContent = 'flex-start';
                    
                    // 기존 텍스트를 블럭으로 표시
                    if (extracurricularMergedTexts && extracurricularMergedTexts.length > 0) {
                        extracurricularMergedTexts.forEach(text => {
                            const block = createExtracurricularBlock(text);
                            wrap.appendChild(block);
                        });
                    }
                    // 비어있을 때도 안내 텍스트 표시하지 않음
                    
                    if (extracurricularMergedTexts && extracurricularMergedTexts.length > 0) {
                        tdRequired.appendChild(wrap);
                    }
                    
                    // 클릭 이벤트로 편집 모드 진입
                    tdRequired.addEventListener('click', function() {
                        if (tdRequired.dataset.editing === 'true') return; // 이미 편집 중이면 무시
                        
                        tdRequired.dataset.editing = 'true';
                        tdRequired.innerHTML = '';
                        tdRequired.contentEditable = 'true';
                        tdRequired.style.padding = '8px';
                        tdRequired.style.textAlign = 'left';
                        tdRequired.style.fontWeight = 'normal';
                        
                        // 기존 텍스트 복원
                        if (extracurricularMergedTexts && extracurricularMergedTexts.length > 0) {
                            tdRequired.innerHTML = extracurricularMergedTexts.join('<br>');
                        }
                        
                        tdRequired.focus();
                        
                        // blur 이벤트로 텍스트 저장
                        const handleBlur = function() {
                            const content = this.innerHTML;
                            
                            // <br> 태그를 기준으로 분할하고, 다양한 형식의 줄바꿈 처리
                            const texts = content
                                .replace(/<div>/gi, '<br>')
                                .replace(/<\/div>/gi, '')
                                .replace(/<p>/gi, '<br>')
                                .replace(/<\/p>/gi, '')
                                .split(/<br\s*\/?>/i)
                                .map(t => t.trim())
                                .filter(t => t && !t.includes('비교과 활동을 입력하세요'));
                            
                            extracurricularMergedTexts = texts;
                            
                            // 편집 상태 해제
                            tdRequired.dataset.editing = 'false';
                            tdRequired.contentEditable = 'false';
                            
                            // 테이블 다시 렌더링
                            renderCommonValuesTable();
                            
                            // 이벤트 리스너 제거
                            tdRequired.removeEventListener('blur', handleBlur);
                        };
                        
                        tdRequired.addEventListener('blur', handleBlur);
                    });
                } else {
                    // 일반모드: 텍스트를 블록으로 표시
                    tdRequired.classList.remove('editable-cell');
                    tdRequired.style.cursor = '';
                    tdRequired.contentEditable = 'false';
                    tdRequired.style.padding = '4px';
                    
                    const wrap = document.createElement('div');
                    wrap.className = 'block-wrap';
                    wrap.style.justifyContent = 'flex-start';
                    
                    if (extracurricularMergedTexts && extracurricularMergedTexts.length > 0) {
                        extracurricularMergedTexts.forEach(text => {
                            const block = createExtracurricularBlock(text);
                            wrap.appendChild(block);
                        });
                    }
                    // 비어있을 때는 아무것도 표시하지 않음 (안내 텍스트 제거)
                    
                    tdRequired.appendChild(wrap);
                }
            }
            
            // 나머지 셀들은 숨기기
            const tdRequiredCredit = document.getElementById(`commonValues-cell-${subjectType}-필수-학점`);
            if (tdRequiredCredit) tdRequiredCredit.style.display = 'none';
            
            const tdElective = document.getElementById(`commonValues-cell-${subjectType}-선택`);
            if (tdElective) tdElective.style.display = 'none';
            
            const tdElectiveCredit = document.getElementById(`commonValues-cell-${subjectType}-선택-학점`);
            if (tdElectiveCredit) tdElectiveCredit.style.display = 'none';
        } else {
            // 일반 과목분류 처리
            // 전공필수 (교과목 블럭)
            const tdRequired = document.getElementById(`commonValues-cell-${subjectType}-필수`);
            if (tdRequired) {
                tdRequired.innerHTML = '';
                tdRequired.colSpan = 1; // 병합 해제
                tdRequired.style.textAlign = '';
                tdRequired.style.fontWeight = '';
                tdRequired.style.backgroundColor = '';
                const requiredCourses = courses.filter(c => c.subjectType === subjectType && c.isRequired === '필수');
                const wrap = document.createElement('div');
                wrap.className = 'block-wrap';
                requiredCourses.forEach(course => {
                    const block = createCourseBlock(course, false, false);
                    wrap.appendChild(block);
                });
                tdRequired.appendChild(wrap);
                tdRequired.addEventListener('dragover', handleCommonValuesDragOver);
                tdRequired.addEventListener('drop', handleCommonValuesDrop);
            }

            // 전공필수 학점 표시 복원
            const tdRequiredCredit = document.getElementById(`commonValues-cell-${subjectType}-필수-학점`);
            if (tdRequiredCredit) {
                tdRequiredCredit.style.display = '';
                const requiredCourses = courses.filter(c => c.subjectType === subjectType && c.isRequired === '필수');
                tdRequiredCredit.textContent = requiredCourses.reduce((sum, c) => sum + (c.credits || 0), 0);
            }

            // 전공선택 (교과목 블럭)
            const tdElective = document.getElementById(`commonValues-cell-${subjectType}-선택`);
            if (tdElective) {
                tdElective.innerHTML = '';
                tdElective.style.display = '';
                const electiveCourses = courses.filter(c => c.subjectType === subjectType && c.isRequired === '선택');
                const wrap = document.createElement('div');
                wrap.className = 'block-wrap';
                electiveCourses.forEach(course => {
                    const block = createCourseBlock(course, false, false);
                    wrap.appendChild(block);
                });
                tdElective.appendChild(wrap);
                tdElective.addEventListener('dragover', handleCommonValuesDragOver);
                tdElective.addEventListener('drop', handleCommonValuesDrop);
            }
            // 전공선택 학점
            const tdElectiveCredit = document.getElementById(`commonValues-cell-${subjectType}-선택-학점`);
            if (tdElectiveCredit) {
                tdElectiveCredit.style.display = '';
                const electiveCourses = courses.filter(c => c.subjectType === subjectType && c.isRequired === '선택');
                tdElectiveCredit.textContent = electiveCourses.reduce((sum, c) => sum + (c.credits || 0), 0);
            }
        }
        // 공통가치대응I, II, III (여러 줄 표시 지원)
        const tdValue1 = document.getElementById(`commonValues-cell-${subjectType}-value1`);
        if (tdValue1) {
            // 모든 행(비교과 포함)에서 블럭 드롭 가능하도록 설정
            let wrap = tdValue1.querySelector('.block-wrap');
            if (!wrap) {
                wrap = document.createElement('div');
                wrap.className = 'block-wrap';
                tdValue1.appendChild(wrap);
            }
            wrap.innerHTML = '';
            
            // 비교과 행도 일반 행과 동일하게 처리
            tdValue1.style.backgroundColor = ''; // 배경색 제거
            tdValue1.style.cursor = 'default';
            tdValue1.contentEditable = 'false';
            tdValue1.classList.remove('editable-cell');
            
            // [수정] 복사된 블럭 정보로 렌더링 (교과목 + 비교과)
            if (commonValuesCopiedBlocks[subjectType] && Array.isArray(commonValuesCopiedBlocks[subjectType].value1)) {
                commonValuesCopiedBlocks[subjectType].value1.forEach(id => {
                    if (id.startsWith('extracurricular-')) {
                        // 비교과 블럭 처리
                        const name = window.extracurricularNameMap ? window.extracurricularNameMap[id] : id.replace('extracurricular-', '');
                        const block = createExtracurricularBlock(name);
                        wrap.appendChild(block);
                    } else {
                        // 일반 교과목 처리
                        const course = courses.find(c => c.id === id);
                        if (course) {
                            const block = createCourseBlock(course, false, false);
                            wrap.appendChild(block);
                        }
                    }
                });
            }
            
            // 비교과 행의 경우 extracurricularBlocks도 확인 (하위 호환성)
            if (subjectType === '비교과' && extracurricularBlocks && extracurricularBlocks.value1) {
                extracurricularBlocks.value1.forEach(name => {
                    const block = createExtracurricularBlock(name);
                    wrap.appendChild(block);
                });
            }
            
            tdValue1.addEventListener('dragover', handleCommonValuesDragOver);
            tdValue1.addEventListener('drop', handleCommonValuesDrop);
            
            // 셀이 편집 중이면 건드리지 않음
            if (!tdValue1.classList.contains('editing-cell')) {
                // 버전 복원 시에도 교과목 블럭이 이미 렌더링되었으므로 텍스트를 설정하지 않음
                if (!window.isRestoringVersion) {
                    // 기존 내용이 있으면 보존, 없으면 데이터에서 가져오기
                    const existingContent = wrap.innerHTML.trim();
                    if (!existingContent) {
                        const value = (commonValuesCellTexts?.[subjectType]?.value1 || '').replace(/\n/g, '<br>');
                        wrap.innerHTML = value;
                    }
                }
            }
            
            if (isEditModeCommonValues) {
                // [수정] VALUE1,2,3 셀은 텍스트 편집 불가능하도록 설정
                tdValue1.classList.remove('editable-cell');
                tdValue1.style.cursor = '';
                tdValue1.style.position = '';
                tdValue1.onclick = null;
            } else {
                tdValue1.classList.remove('editable-cell');
                tdValue1.style.cursor = '';
                tdValue1.style.position = '';
                tdValue1.onclick = null;
            }
        }
        const tdValue2 = document.getElementById(`commonValues-cell-${subjectType}-value2`);
        if (tdValue2) {
            // 모든 행(비교과 포함)에서 블럭 드롭 가능하도록 설정
            let wrap = tdValue2.querySelector('.block-wrap');
            if (!wrap) {
                wrap = document.createElement('div');
                wrap.className = 'block-wrap';
                tdValue2.appendChild(wrap);
            }
            wrap.innerHTML = '';
            
            // 비교과 행도 일반 행과 동일하게 처리
            tdValue2.style.backgroundColor = ''; // 배경색 제거
            tdValue2.style.cursor = 'default';
            tdValue2.contentEditable = 'false';
            tdValue2.classList.remove('editable-cell');
            
            // [수정] 복사된 블럭 정보로 렌더링 (교과목 + 비교과)
            if (commonValuesCopiedBlocks[subjectType] && Array.isArray(commonValuesCopiedBlocks[subjectType].value2)) {
                commonValuesCopiedBlocks[subjectType].value2.forEach(id => {
                    if (id.startsWith('extracurricular-')) {
                        // 비교과 블럭 처리
                        const name = window.extracurricularNameMap ? window.extracurricularNameMap[id] : id.replace('extracurricular-', '');
                        const block = createExtracurricularBlock(name);
                        wrap.appendChild(block);
                    } else {
                        // 일반 교과목 처리
                        const course = courses.find(c => c.id === id);
                        if (course) {
                            const block = createCourseBlock(course, false, false);
                            wrap.appendChild(block);
                        }
                    }
                });
            }
            
            // 비교과 행의 경우 extracurricularBlocks도 확인 (하위 호환성)
            if (subjectType === '비교과' && extracurricularBlocks && extracurricularBlocks.value2) {
                extracurricularBlocks.value2.forEach(name => {
                    const block = createExtracurricularBlock(name);
                    wrap.appendChild(block);
                });
            }
            
            tdValue2.addEventListener('dragover', handleCommonValuesDragOver);
            tdValue2.addEventListener('drop', handleCommonValuesDrop);
            
            // 셀이 편집 중이면 건드리지 않음
            if (!tdValue2.classList.contains('editing-cell')) {
                // 버전 복원 시에도 교과목 블럭이 이미 렌더링되었으므로 텍스트를 설정하지 않음
                if (!window.isRestoringVersion) {
                    // 기존 내용이 있으면 보존, 없으면 데이터에서 가져오기
                    const existingContent = wrap.innerHTML.trim();
                    if (!existingContent) {
                        const value = (commonValuesCellTexts?.[subjectType]?.value2 || '').replace(/\n/g, '<br>');
                        wrap.innerHTML = value;
                    }
                }
            }
            
            if (isEditModeCommonValues) {
                // [수정] VALUE1,2,3 셀은 텍스트 편집 불가능하도록 설정
                tdValue2.classList.remove('editable-cell');
                tdValue2.style.cursor = '';
                tdValue2.style.position = '';
                tdValue2.onclick = null;
            } else {
                tdValue2.classList.remove('editable-cell');
                tdValue2.style.cursor = '';
                tdValue2.style.position = '';
                tdValue2.onclick = null;
            }
        }
        const tdValue3 = document.getElementById(`commonValues-cell-${subjectType}-value3`);
        if (tdValue3) {
            // 모든 행(비교과 포함)에서 블럭 드롭 가능하도록 설정
            let wrap = tdValue3.querySelector('.block-wrap');
            if (!wrap) {
                wrap = document.createElement('div');
                wrap.className = 'block-wrap';
                tdValue3.appendChild(wrap);
            }
            wrap.innerHTML = '';
            
            // 비교과 행도 일반 행과 동일하게 처리
            tdValue3.style.backgroundColor = ''; // 배경색 제거
            tdValue3.style.cursor = 'default';
            tdValue3.contentEditable = 'false';
            tdValue3.classList.remove('editable-cell');
            
            // [수정] 복사된 블럭 정보로 렌더링 (교과목 + 비교과)
            if (commonValuesCopiedBlocks[subjectType] && Array.isArray(commonValuesCopiedBlocks[subjectType].value3)) {
                commonValuesCopiedBlocks[subjectType].value3.forEach(id => {
                    if (id.startsWith('extracurricular-')) {
                        // 비교과 블럭 처리
                        const name = window.extracurricularNameMap ? window.extracurricularNameMap[id] : id.replace('extracurricular-', '');
                        const block = createExtracurricularBlock(name);
                        wrap.appendChild(block);
                    } else {
                        // 일반 교과목 처리
                        const course = courses.find(c => c.id === id);
                        if (course) {
                            const block = createCourseBlock(course, false, false);
                            wrap.appendChild(block);
                        }
                    }
                });
            }
            
            // 비교과 행의 경우 extracurricularBlocks도 확인 (하위 호환성)
            if (subjectType === '비교과' && extracurricularBlocks && extracurricularBlocks.value3) {
                extracurricularBlocks.value3.forEach(name => {
                    const block = createExtracurricularBlock(name);
                    wrap.appendChild(block);
                });
            }
            
            tdValue3.addEventListener('dragover', handleCommonValuesDragOver);
            tdValue3.addEventListener('drop', handleCommonValuesDrop);
            
            // 셀이 편집 중이면 건드리지 않음
            if (!tdValue3.classList.contains('editing-cell')) {
                // 복원 시에는 기존 내용을 무시하고 데이터에서 가져오기
                if (window.isRestoringVersion) {
                    const value = (commonValuesCellTexts?.[subjectType]?.value3 || '').replace(/\n/g, '<br>');
                    wrap.innerHTML = value;
                } else {
                    // 기존 내용이 있으면 보존, 없으면 데이터에서 가져오기
                    const existingContent = wrap.innerHTML.trim();
                    if (!existingContent) {
                        const value = (commonValuesCellTexts?.[subjectType]?.value3 || '').replace(/\n/g, '<br>');
                        wrap.innerHTML = value;
                    }
                }
            }
            
            if (isEditModeCommonValues) {
                // [수정] VALUE1,2,3 셀은 텍스트 편집 불가능하도록 설정
                tdValue3.classList.remove('editable-cell');
                tdValue3.style.cursor = '';
                tdValue3.style.position = '';
                tdValue3.onclick = null;
            } else {
                tdValue3.classList.remove('editable-cell');
                tdValue3.style.cursor = '';
                tdValue3.style.position = '';
                tdValue3.onclick = null;
            }
        }
        // 전공필수 학점 (교과목 블럭 드롭 불가, 학점 합계만 표시)
        const tdRequiredCredit = document.getElementById(`commonValues-cell-${subjectType}-필수-학점`);
        if (tdRequiredCredit) {
            const requiredCourses = courses.filter(c => c.subjectType === subjectType && c.isRequired === '필수');
            tdRequiredCredit.textContent = requiredCourses.reduce((sum, c) => sum + (c.credits || 0), 0);
        }
    });

    // 미분류 교과목 별도 표 렌더링(기존 방식 유지)
    const unclassifiedTbody = document.getElementById('unclassifiedTableBody');
    if (unclassifiedTbody) {
        unclassifiedTbody.innerHTML = '';
        const unclassifiedCourses = courses.filter(c => c.subjectType === '미분류' && c.category !== '교양');
        if (unclassifiedCourses.length > 0) {
            const tr = document.createElement('tr');
            const tdType = document.createElement('td');
            tdType.className = 'col-type';
            tdType.textContent = '미분류';
            tr.appendChild(tdType);
            const tdRequired = document.createElement('td');
            tdRequired.className = 'col-major-required';
            tdRequired.id = 'commonValues-cell-미분류-필수';
            const requiredUnclassified = unclassifiedCourses.filter(c => c.isRequired === '필수');
            requiredUnclassified.forEach(course => {
                const block = createCourseBlock(course, false, false);
                // 드래그 가능 여부는 createCourseBlock 내부에서 처리되므로 별도 설정 불필요
                tdRequired.appendChild(block);
            });
            // 드래그 이벤트 리스너 설정
            tdRequired.addEventListener('dragover', handleCommonValuesDragOver);
            tdRequired.addEventListener('drop', handleCommonValuesDrop);
            tr.appendChild(tdRequired);
            const tdRequiredCredit = document.createElement('td');
            tdRequiredCredit.className = 'col-major-required-credit';
            tdRequiredCredit.id = 'commonValues-cell-미분류-필수-학점';
            tdRequiredCredit.textContent = requiredUnclassified.reduce((sum, c) => sum + (c.credits || 0), 0);
            tr.appendChild(tdRequiredCredit);
            const tdElective = document.createElement('td');
            tdElective.className = 'col-major-elective';
            tdElective.id = 'commonValues-cell-미분류-선택';
            const electiveUnclassified = unclassifiedCourses.filter(c => c.isRequired === '선택');
            electiveUnclassified.forEach(course => {
                const block = createCourseBlock(course, false, false);
                // 드래그 가능 여부는 createCourseBlock 내부에서 처리되므로 별도 설정 불필요
                tdElective.appendChild(block);
            });
            // 드래그 이벤트 리스너 설정
            tdElective.addEventListener('dragover', handleCommonValuesDragOver);
            tdElective.addEventListener('drop', handleCommonValuesDrop);
            tr.appendChild(tdElective);
            const tdElectiveCredit = document.createElement('td');
            tdElectiveCredit.className = 'col-major-elective-credit';
            tdElectiveCredit.id = 'commonValues-cell-미분류-선택-학점';
            tdElectiveCredit.textContent = electiveUnclassified.reduce((sum, c) => sum + (c.credits || 0), 0);
            tr.appendChild(tdElectiveCredit);
            
            unclassifiedTbody.appendChild(tr);
        }
    }

    // 표 아래에 배치되지 않은 교과목 블럭 나열 (미분류 제외)
    const assignedIds = new Set();
    subjectTypes.forEach(subjectType => {
        courses.forEach(c => {
            if (c.subjectType === subjectType) {
                assignedIds.add(c.id);
            }
        });
    });
    courses.forEach(c => {
        if (c.subjectType === '미분류') {
            assignedIds.add(c.id);
        }
    });
    const unassigned = courses.filter(c => !assignedIds.has(c.id));
    const unassignedDiv = document.getElementById('commonValuesUnassignedBlocks');
    if (unassignedDiv) {
        unassignedDiv.innerHTML = '';
        if (unassigned.length > 0) {
            const label = document.createElement('div');
            label.textContent = '표에 배치되지 않은 교과목';
            label.style.fontWeight = 'bold';
            label.style.marginBottom = '8px';
            unassignedDiv.appendChild(label);
            unassigned.forEach(course => {
                const block = createCourseBlock(course, false, false);
                unassignedDiv.appendChild(block);
            });
        }
    }
    
    // 모든 렌더링 작업 끝난 후 그래프도 갱신
    renderCommonValuesNetworkGraph();
}

// 공통가치대응 드래그 오버/드롭 이벤트 (curriculum과 유사하게)
function handleCommonValuesDragOver(e) {
    e.preventDefault();
    
    // 드래그 중인 데이터가 없으면 드롭 불가
    if (!currentDraggedData) {
        e.dataTransfer.dropEffect = 'none';
        return;
    }
    
    // 드롭 대상 셀 확인
    let td = e.target.closest('td');
    if (!td || !td.id.startsWith('commonValues-cell-')) {
        e.dataTransfer.dropEffect = 'none';
        return;
    }
    
    const idParts = td.id.replace('commonValues-cell-', '').split('-');
    const targetSubjectType = idParts[0];
    const targetColumn = idParts[1]; // 필수, 선택, value1, value2, value3
    
    // VALUE 컬럼이 아닌 경우 (전공필수/전공선택)
    if (!targetColumn || !targetColumn.startsWith('value')) {
        e.dataTransfer.dropEffect = 'none';
        return;
    }
    
    // 일반 교과목인 경우 원래 행이 아니면 드롭 불가
    if (currentDraggedData.type === 'course' && currentDraggedData.course.subjectType !== targetSubjectType) {
        e.dataTransfer.dropEffect = 'none';
        return;
    }
    
    // 비교과 블럭인 경우 비교과 행이 아니면 드롭 불가
    if (currentDraggedData.type === 'extracurricular' && targetSubjectType !== '비교과') {
        e.dataTransfer.dropEffect = 'none';
        return;
    }
    
    // 드롭 가능한 경우
    e.dataTransfer.dropEffect = 'move';
}
function handleCommonValuesDrop(e) {
    e.preventDefault();
    // 수정모드가 아닐 때는 무시
    const editModeButton = document.getElementById('editModeToggleCommonValues');
    const isEditMode = editModeButton && editModeButton.classList.contains('active');
    if (!isEditMode) return;

    const data = e.dataTransfer.getData('text/plain');
    let parsedData;
    try {
        parsedData = JSON.parse(data);
    } catch {
        // JSON 파싱 실패시 기존 방식으로 처리 (일반 교과목)
        const course = courses.find(c => c.courseName === data);
        if (!course) return;
        parsedData = { type: 'course', course: course };
    }

    // td의 id에서 subjectType, isRequired 추출
    let td = e.target.closest('td');
    if (!td || !td.id.startsWith('commonValues-cell-')) return;
    // [추가] 드래그 대상 셀의 주요 속성 로그 출력
    // id 예시: commonValues-cell-설계-필수, commonValues-cell-설계-선택, ...
    const idParts = td.id.replace('commonValues-cell-', '').split('-');
    const subjectType = idParts[0];
    const isRequired = idParts[1] === '필수';
    const valueColumn = idParts[1] && idParts[1].startsWith('value');

    // VALUE1,2,3 컬럼에 드롭하는 경우 복사 동작
    if (idParts[1] && idParts[1].startsWith('value')) {
        const valueKey = idParts[1]; // value1, value2, value3
        
        // 일반 교과목의 경우 원래 분류와 다른 행에는 드롭 불가
        if (parsedData.type === 'course' && parsedData.course.subjectType !== subjectType) {
            showToast(`"${parsedData.course.courseName}" 교과목은 ${parsedData.course.subjectType} 행에만 배치할 수 있습니다.`);
            return;
        }
        
        // 비교과 블럭 처리
        if (parsedData.type === 'extracurricular') {
            // 비교과 블럭은 비교과 행에만 배치 가능
            if (subjectType !== '비교과') {
                showToast('비교과 블럭은 비교과 행에만 배치할 수 있습니다.');
                return;
            }
            
            // commonValuesCopiedBlocks에 비교과 블럭도 저장 (과목분류별로 관리)
            if (!commonValuesCopiedBlocks[subjectType]) {
                commonValuesCopiedBlocks[subjectType] = { value1: [], value2: [], value3: [] };
            }
            if (!commonValuesCopiedBlocks[subjectType][valueKey]) {
                commonValuesCopiedBlocks[subjectType][valueKey] = [];
            }
            
            // 비교과 블럭을 고유 ID로 저장 (extracurricular- 접두사 사용)
            const extracurricularId = `extracurricular-${parsedData.name}`;
            if (!commonValuesCopiedBlocks[subjectType][valueKey].includes(extracurricularId)) {
                commonValuesCopiedBlocks[subjectType][valueKey].push(extracurricularId);
            }
            
            // 비교과 블럭 정보를 별도로 저장 (이름 매핑용)
            if (!window.extracurricularNameMap) {
                window.extracurricularNameMap = {};
            }
            window.extracurricularNameMap[extracurricularId] = parsedData.name;
            
            // 표 즉시 재렌더링
            setTimeout(() => {
                renderCommonValuesTable();
            }, 0);
            return;
        }
        
        // 일반 교과목 블럭 처리
        const course = parsedData.course;
        if (!commonValuesCopiedBlocks[subjectType]) {
            commonValuesCopiedBlocks[subjectType] = { value1: [], value2: [], value3: [] };
        }
        if (!commonValuesCopiedBlocks[subjectType][valueKey]) {
            commonValuesCopiedBlocks[subjectType][valueKey] = [];
        }
        if (!commonValuesCopiedBlocks[subjectType][valueKey].includes(course.id)) {
            commonValuesCopiedBlocks[subjectType][valueKey].push(course.id);
        }
        // DOM에만 추가하지 않고, 전체 렌더링에서 반영되도록 함
        // 표 즉시 재렌더링
        setTimeout(() => {
            renderCommonValuesTable();
        }, 0);
        return;
    }

    // 비교과 블럭은 VALUE 컬럼이 아닌 곳으로는 드롭할 수 없음
    if (parsedData.type === 'extracurricular') {
        showToast('비교과 블럭은 공통가치대응 컬럼에만 배치할 수 있습니다.');
        return;
    }

    // 공통가치대응 탭에서는 전공필수/전공선택 컬럼의 수정을 막음
    showToast('공통가치대응 탭에서는 전공필수/전공선택 컬럼을 수정할 수 없습니다.\n교과목 관리 탭에서 수정해주세요.');
    return;
    
    // 아래 코드는 실행되지 않음 (전공필수/전공선택 수정 불가)
    /*
    // 변경 전 값들 저장
    const course = parsedData.course;
    const oldSubjectType = course.subjectType;
    const oldIsRequired = course.isRequired;

    // 교과목의 과목분류와 필수여부 변경
    course.subjectType = subjectType;
    course.isRequired = isRequired ? '필수' : '선택';

    // 변경이력 기록
    const changes = [];
    if (oldSubjectType !== subjectType) {
        changes.push({field: '과목분류', before: oldSubjectType, after: subjectType});
    }
    if (oldIsRequired !== course.isRequired) {
        changes.push({field: '필수여부', before: oldIsRequired, after: course.isRequired});
    }

    if (changes.length > 0) {
        addChangeHistory('수정', course.courseName, changes);
        // [추가] 변경이력 팝업(토스트) 알림
        const changeMsg = `교과목 "${course.courseName}" 속성 변경됨:\n` + changes.map(c => `- ${c.field}: ${c.before} → ${c.after}`).join('\n');
        showToast(changeMsg);
    }

    // 테이블 다시 렌더링
    renderCommonValuesTable();
    renderCourses();
    renderMatrix();
    renderChangeHistoryPanel();
    */
}

// 공통가치대응 수정모드 상태 변수 (전역에서 이미 선언됨)

// 공통가치대응 수정모드 토글 함수
function toggleEditModeCommonValues() {
    if (!requireEditor()) return;
    isEditModeCommonValues = !isEditModeCommonValues;
    const btn = document.getElementById('editModeToggleCommonValues');
    const text = document.getElementById('editModeTextCommonValues');
    if (btn && text) {
        if (isEditModeCommonValues) {
            btn.classList.add('active');
            text.textContent = '표 수정 끄기';
            // 수정모드에서 제목 편집 가능하게 설정
            setCommonValuesTitleEditable(true);
        } else {
            btn.classList.remove('active');
            text.textContent = '표 수정 켜기';
            // 일반모드에서 제목 편집 비활성화
            setCommonValuesTitleEditable(false);
        }
    }
    
    // 셀 편집 중이 아닐 때만 테이블 재렌더링
    if (!isCommonValuesCellEditing) {
    // 테이블 재렌더링(드래그 가능 여부 반영)
    renderCommonValuesTable();
    }
    // 모든 교과목 블럭의 드래그 가능 여부 업데이트
    updateCommonValuesCourseBlocksDraggable();
}

// 과목분류별 배지 클래스 반환
function getSubjectTypeClass(subjectType) {
    switch(subjectType) {
        case '미분류': return 'type-unclassified';
        case '설계': return 'type-design';
        case '디지털': return 'type-digital';
        case '역사': return 'type-history';
        case '이론': return 'type-theory';
        case '도시': return 'type-urban';
        case '사회': return 'type-social';
        case '기술': return 'type-tech';
        case '실무': return 'type-practice';
        case '비교과': return 'type-extracurricular';
        default: return 'type-default';
    }
}

// 공통가치대응 교과목 블록의 드래그 가능 여부 업데이트
function updateCommonValuesCourseBlocksDraggable() {
    // 공통가치대응 탭의 수정모드 상태 변수 사용
    const isEditMode = isEditModeCommonValues;
    
    // 공통가치대응 테이블 내의 모든 교과목 블록
    const commonValuesBlocks = document.querySelectorAll('#commonValuesTable .course-block');
    commonValuesBlocks.forEach(block => {
        block.draggable = isEditMode;
    });
    
    // 미분류 테이블 내의 모든 교과목 블록
    const unclassifiedBlocks = document.querySelectorAll('#unclassifiedTable .course-block');
    unclassifiedBlocks.forEach(block => {
        block.draggable = isEditMode;
    });
    
    // 배치되지 않은 교과목 블럭들
    const unassignedBlocks = document.querySelectorAll('#commonValuesUnassignedBlocks .course-block');
    unassignedBlocks.forEach(block => {
        block.draggable = isEditMode;
    });
}
// 색상 기준 전환 상태 변수 (true: 과목분류, false: 구분)
let colorModeBySubjectType = true;
// 색상 기준 전환 함수
function toggleColorMode() {
    colorModeBySubjectType = !colorModeBySubjectType;
    const slider = document.getElementById('toggleSlider');
    const text = document.getElementById('colorModeText');
    
    if (slider && text) {
        if (colorModeBySubjectType) {
            // 과목분류 모드: 슬라이더를 왼쪽으로, 회색
            slider.style.left = '3px';
            slider.style.background = '#6c757d';
            text.textContent = '분야';
        } else {
            // 구분 모드: 슬라이더를 오른쪽으로, 녹색
            slider.style.left = '51px';
            slider.style.background = '#28a745';
            text.textContent = '구분';
        }
    }
    
    // 색상 범례 업데이트
    updateColorLegendCommonValues();
    
    // 공통가치대응 탭이 활성화된 경우에만 테이블 재렌더링
    const commonValuesTab = document.getElementById('commonValues');
    if (commonValuesTab && commonValuesTab.classList.contains('active')) {
        // 셀 편집 중이 아닐 때만 테이블 재렌더링
        if (!isCommonValuesCellEditing) {
        renderCommonValuesTable();
        }
        
        // 네트워크 그래프의 노드 색상 업데이트
        if (window.network && window.network.body && window.network.body.data && window.network.body.data.nodes) {
            const allNodes = window.network.body.data.nodes.get();
            const nodeUpdateArray = [];
            
            allNodes.forEach(node => {
                // 학년-학기 노드나 비교과 노드는 스킵
                if (node.group === 'semester' || node.isExtracurricular) return;
                
                // 노드의 과목 정보 찾기
                const course = courses.find(c => c.id === node.id);
                if (!course) return;
                
                // 색상 범례 가져오기
                const { subjectTypeColors, categoryColors } = generateColorLegend();
                let newColor = '#f8f9fa'; // 기본색
                let borderColor = '#bdbdbd'; // 기본 테두리색
                
                if (colorModeBySubjectType) {
                    // 과목분류별 색상
                    newColor = subjectTypeColors[course.subjectType] || '#f5f5f5';
                    // 테두리는 배경색보다 진한 색으로
                    const borderColors = {
                        '설계': '#9e9e9e',
                        '디지털': '#a1887f',
                        '역사': '#d84315',
                        '이론': '#00897b',
                        '도시': '#c2185b',
                        '사회': '#5e35b1',
                        '기술': '#ef6c00',
                        '실무': '#43a047',
                        '비교과': '#757575'
                    };
                    borderColor = borderColors[course.subjectType] || '#757575';
                } else {
                    // 구분별 색상
                    newColor = categoryColors[course.category] || '#f8f9fa';
                    // 테두리는 배경색보다 진한 색으로
                    const borderColors = {
                        '교양': '#6c757d',
                        '건축적사고': '#1976d2',
                        '설계': '#c62828',
                        '기술': '#f57c00',
                        '실무': '#388e3c',
                        '기타': '#7b1fa2'
                    };
                    borderColor = borderColors[course.category] || '#6c757d';
                }
                
                // 노드 색상 업데이트
                nodeUpdateArray.push({
                    id: node.id,
                    color: {
                        background: newColor,
                        border: borderColor,
                        highlight: {
                            background: newColor,
                            border: borderColor
                        }
                    }
                });
            });
            
            // 업데이트 적용
            if (nodeUpdateArray.length > 0) {
                window.network.body.data.nodes.update(nodeUpdateArray);
            }
        } else {
            // 네트워크가 없으면 전체 그래프 재렌더링
            if (typeof renderCommonValuesNetworkGraph === 'function') {
                renderCommonValuesNetworkGraph();
            }
        }
    }
    
    // 이수모형 탭도 함께 갱신 (동기화)
    const curriculumTab = document.getElementById('curriculum');
    if (curriculumTab && curriculumTab.classList.contains('active')) {
        renderCurriculumTable();
    }
}

// 색상 기준 전환 상태 변수 (true: 과목분류, false: 구분)
let colorModeBySubjectTypeCurriculum = true;

// 보기 모드 상태 변수 (true: 변경사항 표시, false: 변경사항 적용)
let showChangesModeCurriculum = true;
let showChangesModeCommonValues = false; // 기본값을 변경사항 적용으로 변경

// 보기 모드 전환 함수 (이수모형 탭용)
function toggleViewModeCurriculum() {
    showChangesModeCurriculum = !showChangesModeCurriculum;
    const button = document.getElementById('viewModeToggleCurriculum');
    const text = document.getElementById('viewModeTextCurriculum');
    
    if (button && text) {
        if (showChangesModeCurriculum) {
            // 변경사항 표시 모드
            text.textContent = '변경 표시 끄기';
            button.style.background = '#6c757d';
        } else {
            // 변경사항 적용 모드
            text.textContent = '변경 표시 켜기';
            button.style.background = '#28a745';
        }
    }
    
    // 이수모형 탭이 활성화된 경우에만 테이블 재렌더링
    const curriculumTab = document.getElementById('curriculum');
    if (curriculumTab && curriculumTab.classList.contains('active')) {
        renderCurriculumTable();
    }
}

// 보기 모드 전환 함수 (공통가치대응 탭용)
function toggleViewModeCommonValues() {
    showChangesModeCommonValues = !showChangesModeCommonValues;
    const button = document.getElementById('viewModeToggleCommonValues');
    const text = document.getElementById('viewModeTextCommonValues');
    
    if (button && text) {
        if (showChangesModeCommonValues) {
            // 변경사항 표시 모드
            text.textContent = '변경 표시 끄기';
            button.style.background = '#6c757d';
        } else {
            // 변경사항 적용 모드
            text.textContent = '변경 표시 켜기';
            button.style.background = '#28a745';
        }
    }
    
    // 공통가치대응 탭이 활성화된 경우에만 테이블 재렌더링
    const commonValuesTab = document.getElementById('commonValues');
    if (commonValuesTab && commonValuesTab.classList.contains('active')) {
        renderCommonValuesTable();
    }
}

// 보기 모드 전환 함수 (매트릭스 탭용)
function toggleViewModeMatrix() {
    showChangesModeMatrix = !showChangesModeMatrix;
    const button = document.getElementById('viewModeToggleMatrix');
    const text = document.getElementById('viewModeTextMatrix');
    
    if (button && text) {
        if (showChangesModeMatrix) {
            // 변경사항 표시 모드
            text.textContent = '변경 표시 끄기';
            button.style.background = '#6c757d';
        } else {
            // 변경사항 적용 모드
            text.textContent = '변경 표시 켜기';
            button.style.background = '#28a745';
        }
    }
    
    // 매트릭스 테이블 다시 렌더링
    renderMatrix();
}

// 색상 기준 전환 함수 (이수모형 탭용)
function toggleColorModeCurriculum() {
    colorModeBySubjectTypeCurriculum = !colorModeBySubjectTypeCurriculum;
    const slider = document.getElementById('toggleSliderCurriculum');
    const text = document.getElementById('colorModeTextCurriculum');
    
    if (slider && text) {
        if (colorModeBySubjectTypeCurriculum) {
            // 과목분류 모드: 슬라이더를 왼쪽으로, 회색
            slider.style.left = '3px';
            slider.style.background = '#6c757d';
            text.textContent = '분야';
        } else {
            // 구분 모드: 슬라이더를 오른쪽으로, 녹색
            slider.style.left = '51px';
            slider.style.background = '#28a745';
            text.textContent = '구분';
        }
    }
    
    // 색상 범례 업데이트
    updateColorLegendCurriculum();
    
    // 이수모형 탭이 활성화된 경우에만 테이블 재렌더링
    const curriculumTab = document.getElementById('curriculum');
    if (curriculumTab && curriculumTab.classList.contains('active')) {
        renderCurriculumTable();
    }
    
    // 공통가치대응 탭도 함께 갱신 (동기화)
    const commonValuesTab = document.getElementById('commonValues');
    if (commonValuesTab && commonValuesTab.classList.contains('active')) {
        // 셀 편집 중이 아닐 때만 테이블 재렌더링
        if (!isCommonValuesCellEditing) {
        renderCommonValuesTable();
        
        }
    }

    // 공통가치대응 탭의 네트워크 그래프 노드 색상 업데이트
    if (window.network && window.network.body && window.network.body.data && window.network.body.data.nodes) {
        const allNodes = window.network.body.data.nodes.get();
        const nodeUpdateArray = [];
        
        allNodes.forEach(node => {
            // 학년-학기 노드나 비교과 노드는 스킵
            if (node.group === 'semester' || node.isExtracurricular) return;
            
            // 노드의 과목 정보 찾기
            const course = courses.find(c => c.id === node.id);
            if (!course) return;
            
            // 색상 범례 가져오기
            const { subjectTypeColors, categoryColors } = generateColorLegend();
            let newColor = '#f8f9fa'; // 기본색
            let borderColor = '#bdbdbd'; // 기본 테두리색
            
            if (colorModeBySubjectTypeCurriculum) {
                // 과목분류별 색상
                newColor = subjectTypeColors[course.subjectType] || '#f5f5f5';
                // 테두리는 배경색보다 진한 색으로
                const borderColors = {
                    '설계': '#9e9e9e',
                    '디지털': '#a1887f',
                    '역사': '#d84315',
                    '이론': '#00897b',
                    '도시': '#c2185b',
                    '사회': '#5e35b1',
                    '기술': '#ef6c00',
                    '실무': '#43a047',
                    '비교과': '#757575'
                };
                borderColor = borderColors[course.subjectType] || '#757575';
            } else {
                // 구분별 색상
                newColor = categoryColors[course.category] || '#f8f9fa';
                // 테두리는 배경색보다 진한 색으로
                const borderColors = {
                    '교양': '#6c757d',
                    '건축적사고': '#1976d2',
                    '설계': '#c62828',
                    '기술': '#f57c00',
                    '실무': '#388e3c',
                    '기타': '#7b1fa2'
                };
                borderColor = borderColors[course.category] || '#6c757d';
            }
            
            // 노드 색상 업데이트
            nodeUpdateArray.push({
                id: node.id,
                color: {
                    background: newColor,
                    border: borderColor,
                    highlight: {
                        background: newColor,
                        border: borderColor
                    }
                }
            });
        });
        
        // 업데이트 적용
        if (nodeUpdateArray.length > 0) {
            window.network.body.data.nodes.update(nodeUpdateArray);
        }
    } else {
        // 네트워크가 없으면 전체 그래프 재렌더링
    if (typeof renderCommonValuesNetworkGraph === 'function') {
        const commonValuesTab = document.getElementById('commonValues');
        if (commonValuesTab && commonValuesTab.classList.contains('active')) {
            renderCommonValuesNetworkGraph();
            }
        }
    }
}

// 공통가치대응 VALUE1,2,3 셀의 복사된 블럭 정보를 관리하는 전역 객체
let commonValuesCopiedBlocks = {};

// 비교과 VALUE 셀의 텍스트 정보를 관리하는 전역 객체
let extracurricularTexts = { value1: [], value2: [], value3: [] };

// 비교과 블럭 정보를 관리하는 전역 객체
let extracurricularBlocks = { value1: [], value2: [], value3: [] };

// 비교과 병합 셀의 텍스트 정보를 관리하는 전역 배열
let extracurricularMergedTexts = [];

// [추가] 드래그 시작한 셀 정보를 저장하는 전역 변수
let draggedFromCell = null;

// 드래그 중인 요소의 데이터를 저장하는 전역 변수
let currentDraggedData = null;

// 비교과 텍스트를 임시 교과목 블록으로 생성하는 함수
function createExtracurricularBlock(text) {
    const block = document.createElement('div');
    block.className = 'course-block course-block-type-extracurricular';
    block.dataset.extracurricularText = text;
    
    // 블록 내용 설정 - 이름만 표시
    let blockContent = `<div class="course-block-title">${text}</div>`;
    
    block.innerHTML = blockContent;
    
    // 현재 설정된 글씨 크기 적용
    block.style.fontSize = commonValuesFontSize + 'px';
    
    // 블록 내부 텍스트 요소들의 폰트 사이즈도 업데이트
    const title = block.querySelector('.course-block-title');
    
    if (title) {
        title.style.fontSize = commonValuesFontSize + 'px';
    }
    
    // 드래그 기능 추가
    block.draggable = true;
    block.style.cursor = 'move';
    
    // 드래그 이벤트 핸들러
    block.addEventListener('dragstart', function(e) {
        e.dataTransfer.effectAllowed = 'move';
        const dragData = {
            type: 'extracurricular',
            name: text
        };
        e.dataTransfer.setData('text/plain', JSON.stringify(dragData));
        
        // 드래그 중인 비교과 데이터를 전역 변수에 저장
        currentDraggedData = dragData;
        
        // 드래그 시작 셀 정보 저장 (VALUE 컬럼에서 드래그 시)
        const td = block.closest('td');
        if (td && td.id) {
            const idParts = td.id.replace('commonValues-cell-', '').split('-');
            if (idParts[1] && idParts[1].startsWith('value')) {
                draggedFromCell = {
                    subjectType: idParts[0],
                    valueKey: idParts[1]
                };
            }
        }
        
        block.classList.add('dragging');
        setTimeout(() => showDeleteZone(), 0);
    });
    
    block.addEventListener('dragend', function(e) {
        block.classList.remove('dragging');
        hideDeleteZone();
    });
    
    return block;
}

// 삭제 ZONE 표시 함수
function showDeleteZone() {
    let deleteZone = document.getElementById('deleteZone');
    if (!deleteZone) {
        deleteZone = document.createElement('div');
        deleteZone.id = 'deleteZone';
        deleteZone.innerHTML = `
            <div style="
                position: fixed;
                right: 32px;
                bottom: 32px;
                background: #dc3545;
                color: white;
                padding: 20px;
                border-radius: 10px;
                text-align: center;
                z-index: 10000;
                box-shadow: 0 4px 20px rgba(0,0,0,0.3);
                border: 3px dashed #fff;
                min-width: 200px;
            ">
                <div style="font-size: 24px; margin-bottom: 10px;">🗑️</div>
                <div style="font-weight: bold; margin-bottom: 5px;">삭제 영역</div>
                <div style="font-size: 14px;">블럭을 여기에 드롭하면 삭제됩니다</div>
            </div>
        `;
        document.body.appendChild(deleteZone);
        
        // 드롭 이벤트 설정
        deleteZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            deleteZone.style.background = '#c82333';
        });
        
        deleteZone.addEventListener('dragleave', (e) => {
            deleteZone.style.background = '#dc3545';
        });
        
        deleteZone.addEventListener('drop', (e) => {
            e.preventDefault();
            const data = e.dataTransfer.getData('text/plain');
            let parsedData;
            try {
                parsedData = JSON.parse(data);
            } catch {
                // JSON 파싱 실패시 기존 방식으로 처리 (일반 교과목)
                const course = courses.find(c => c.courseName === data);
                if (course) {
                    parsedData = { type: 'course', course: course, name: data };
                }
            }
            
            if (parsedData && draggedFromCell) {
                const { subjectType, valueKey } = draggedFromCell;
                
                if (parsedData.type === 'extracurricular') {
                    // 비교과 블럭 삭제
                    const extracurricularId = `extracurricular-${parsedData.name}`;
                    if (commonValuesCopiedBlocks[subjectType] && commonValuesCopiedBlocks[subjectType][valueKey]) {
                        const index = commonValuesCopiedBlocks[subjectType][valueKey].indexOf(extracurricularId);
                        if (index > -1) {
                            commonValuesCopiedBlocks[subjectType][valueKey].splice(index, 1);
                        }
                    }
                    
                    // 하위 호환성을 위한 extracurricularBlocks에서도 삭제
                    if (subjectType === '비교과' && extracurricularBlocks && extracurricularBlocks[valueKey]) {
                        const index = extracurricularBlocks[valueKey].indexOf(parsedData.name);
                        if (index > -1) {
                            extracurricularBlocks[valueKey].splice(index, 1);
                        }
                    }
                    
                    // 셀의 텍스트도 제거
                    if (commonValuesCellTexts && commonValuesCellTexts[subjectType] && commonValuesCellTexts[subjectType][valueKey]) {
                        commonValuesCellTexts[subjectType][valueKey] = '';
                    }
                    
                    showToast(`"${parsedData.name}" 비교과 블럭이 삭제되었습니다.`);
                } else if (parsedData.type === 'course') {
                    // 일반 교과목 블럭 삭제
                    if (commonValuesCopiedBlocks[subjectType] && commonValuesCopiedBlocks[subjectType][valueKey]) {
                        const index = commonValuesCopiedBlocks[subjectType][valueKey].indexOf(parsedData.course.id);
                        if (index > -1) {
                            commonValuesCopiedBlocks[subjectType][valueKey].splice(index, 1);
                        }
                    }
                    
                    // 셀의 텍스트도 제거
                    if (commonValuesCellTexts && commonValuesCellTexts[subjectType] && commonValuesCellTexts[subjectType][valueKey]) {
                        commonValuesCellTexts[subjectType][valueKey] = '';
                    }
                    
                    showToast(`"${parsedData.course.courseName}" 블럭이 삭제되었습니다.`);
                }
                
                // 테이블 다시 렌더링
                renderCommonValuesTable();
            }
            // 드래그 시작 셀 정보 초기화
            draggedFromCell = null;
            hideDeleteZone();
        });
    }
    deleteZone.style.display = 'block';
}

// 삭제 ZONE 숨기기 함수
function hideDeleteZone() {
    const deleteZone = document.getElementById('deleteZone');
    if (deleteZone) {
        deleteZone.style.display = 'none';
    }
}

// 공통가치대응 탭 글씨크기 상태 변수
let commonValuesFontSize = 14;

function updateCommonValuesFontSize() {
    // CSS 변수로 폰트 크기 적용 (공통가치대응 탭에만 영향)
    document.documentElement.style.setProperty('--font-size', commonValuesFontSize + 'px');
    // 폰트 크기 표시 UI 동기화
    const display = document.getElementById('commonValues-font-size-display');
    if (display) display.textContent = commonValuesFontSize + 'px';
    
    // 화살표 즉시 업데이트
    setTimeout(() => {
        const movedCoursesForGhost = getMovedCoursesForGhost();
        drawMoveArrows(movedCoursesForGhost);
    }, 10);
}

function increaseCommonValuesFontSize() {
    if (commonValuesFontSize < 24) {
        commonValuesFontSize += 1;
        updateCommonValuesFontSize();
    }
}

function decreaseCommonValuesFontSize() {
    if (commonValuesFontSize > 10) {
        commonValuesFontSize -= 1;
        updateCommonValuesFontSize();
    }
}

// 공통가치대응 탭을 렌더링할 때 폰트 크기도 반영
const originalRenderCommonValuesTable = renderCommonValuesTable;
renderCommonValuesTable = function() {
    originalRenderCommonValuesTable.apply(this, arguments);
    updateCommonValuesFontSize();
}

window.increaseCommonValuesFontSize = increaseCommonValuesFontSize;
window.decreaseCommonValuesFontSize = decreaseCommonValuesFontSize;

function toggleCommonValuesFullscreen() {
    const commonValuesContent = document.getElementById('commonValues');
    const fullscreenText = document.getElementById('commonValues-fullscreen-text');
    if (!commonValuesContent || !fullscreenText) return;
    if (commonValuesContent.classList.contains('fullscreen-active')) {
        commonValuesContent.classList.remove('fullscreen-active');
        fullscreenText.textContent = '전체 화면';
    } else {
        commonValuesContent.classList.add('fullscreen-active');
        fullscreenText.textContent = '화면 축소';
    }
}
window.toggleCommonValuesFullscreen = toggleCommonValuesFullscreen;

// 공통가치대응 셀 텍스트 저장용 객체
let commonValuesCellTexts = {};

function startCommonValuesCellEdit(cell, subjectType, valueKey) {
    if (cell.classList.contains('editing-cell')) return;
    
    // 셀 편집 중 플래그 설정
    isCommonValuesCellEditing = true;
    
    // block-wrap에서 실제 내용 가져오기
    const blockWrap = cell.querySelector('.block-wrap');
    let originalContent = '';
    
    if (blockWrap) {
        originalContent = blockWrap.innerHTML || '';
        // <br> 태그를 줄바꿈으로 변환
        originalContent = originalContent.replace(/<br\s*\/?>/gi, '\n');
        // HTML 태그 제거
        originalContent = originalContent.replace(/<[^>]*>/g, '');
        originalContent = originalContent.trim();
    } else {
        originalContent = cell.textContent || '';
    }
    
    cell.setAttribute('data-original-content', originalContent);
    cell.classList.add('editing-cell');
    
    // textarea 생성 (셀 전체 영역 사용)
    const textarea = document.createElement('textarea');
    textarea.value = originalContent;
    textarea.className = 'cell-edit-textarea';
    textarea.style.width = '100%';
    textarea.style.height = '100%';
    textarea.style.minHeight = '100%';
    textarea.style.overflow = 'auto';
    textarea.style.padding = '4px';
    textarea.style.margin = '0';
    textarea.style.borderRadius = '4px';
    textarea.style.border = '1.5px solidrgb(250, 0, 0)';
    textarea.style.background = '#bdbdbd';
    textarea.style.fontSize = 'inherit';
    textarea.style.fontFamily = 'inherit';
    textarea.style.resize = 'none';
    textarea.style.outline = 'none';
    textarea.style.position = 'absolute';
    textarea.style.top = '0';
    textarea.style.left = '0';
    textarea.style.right = '0';
    textarea.style.bottom = '0';
    
    // autosize
    function autosize(el) {
        el.style.height = 'auto';
        el.style.height = (el.scrollHeight) + 'px';
    }
    textarea.addEventListener('input', function() { autosize(textarea); });
    setTimeout(function() { autosize(textarea); }, 0);
    
    // 이벤트
    textarea.addEventListener('blur', () => saveCommonValuesCellEdit(cell, textarea.value, subjectType, valueKey));
    textarea.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            cancelCommonValuesCellEdit(cell);
        }
        // Enter는 줄바꿈만, 저장은 blur로
    });
    
    cell.innerHTML = '';
    cell.appendChild(textarea);
    textarea.focus();
    textarea.select();
}
function saveCommonValuesCellEdit(cell, newValue, subjectType, valueKey) {
    // 임시 저장소 초기화
    if (!tempCommonValuesCellTexts[subjectType]) tempCommonValuesCellTexts[subjectType] = {};
    
    // 실제 데이터 저장소 초기화
    if (!commonValuesCellTexts[subjectType]) commonValuesCellTexts[subjectType] = {};
    
    // 모든 줄바꿈을 \n으로 통일해서 저장
    const normalized = newValue.replace(/\r\n|\r|\n/g, '\n');
    
    // 임시 저장소에 저장
    tempCommonValuesCellTexts[subjectType][valueKey] = normalized;
    
    // 실제 데이터에도 반영 (임시 데이터는 버전 저장 시 사용)
    commonValuesCellTexts[subjectType][valueKey] = normalized;
    
    cell.classList.remove('editing-cell');
    cell.removeAttribute('data-original-content');
    
    // block-wrap에 내용 저장 (다른 셀에 영향 주지 않도록 직접 업데이트)
    const blockWrap = cell.querySelector('.block-wrap');
    if (blockWrap) {
        // 표시할 때는 \n을 <br>로 변환
        blockWrap.innerHTML = normalized.replace(/\n/g, '<br>');
    } else {
        // block-wrap이 없는 경우 셀에 직접 저장
        cell.innerHTML = normalized.replace(/\n/g, '<br>');
    }
    
    // 편집 모드 상태에 따라 셀 클래스 및 이벤트 리스너 복원
    if (isEditModeCommonValues) {
        cell.classList.add('editable-cell');
        cell.style.cursor = 'pointer';
        cell.style.position = 'relative';
        cell.onclick = function(e) {
            startCommonValuesCellEdit(cell, subjectType, valueKey);
        };
    } else {
        cell.classList.remove('editable-cell');
        cell.style.cursor = '';
        cell.style.position = '';
        cell.onclick = null;
    }
    
    // 셀 편집 완료 플래그 해제
    isCommonValuesCellEditing = false;
    
    // 같은 행의 다른 셀들이 영향을 받지 않도록 확인
    // 같은 subjectType의 다른 value 셀들이 편집 중이 아닌지 확인
    const valueKeys = ['value1', 'value2', 'value3'];
    let otherCellsEditing = false;
    
    valueKeys.forEach(key => {
        if (key !== valueKey) {
            const otherCell = document.getElementById(`commonValues-cell-${subjectType}-${key}`);
            if (otherCell && otherCell.classList.contains('editing-cell')) {
                otherCellsEditing = true;
            }
        }
    });
    
    // 다른 셀이 편집 중이 아니면 전체 테이블 렌더링 방지
    if (!otherCellsEditing) {
        // 셀 편집 완료 후 전체 테이블 렌더링을 방지하기 위해 플래그 설정
        isCommonValuesCellEditing = false;
        
        // 다른 셀들의 내용을 보존하기 위해 데이터를 업데이트
        valueKeys.forEach(key => {
            if (key !== valueKey) {
                const otherCell = document.getElementById(`commonValues-cell-${subjectType}-${key}`);
                if (otherCell) {
                    const wrap = otherCell.querySelector('.block-wrap');
                    if (wrap) {
                        const existingContent = wrap.innerHTML.trim();
                        if (existingContent) {
                            // 기존 내용을 데이터에 저장
                            if (!commonValuesCellTexts[subjectType]) {
                                commonValuesCellTexts[subjectType] = {};
                            }
                            const textContent = existingContent.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '');
                            commonValuesCellTexts[subjectType][key] = textContent;
                        }
                    }
                }
            }
        });
        
        // 임시 저장소에도 다른 셀들의 내용을 저장
        if (!tempCommonValuesCellTexts[subjectType]) {
            tempCommonValuesCellTexts[subjectType] = {};
        }
        valueKeys.forEach(key => {
            if (key !== valueKey) {
                const otherCell = document.getElementById(`commonValues-cell-${subjectType}-${key}`);
                if (otherCell) {
                    const wrap = otherCell.querySelector('.block-wrap');
                    if (wrap) {
                        const existingContent = wrap.innerHTML.trim();
                        if (existingContent) {
                            const textContent = existingContent.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '');
                            tempCommonValuesCellTexts[subjectType][key] = textContent;
                        }
                    }
                }
            }
        });
    }
    
    showToast('변경사항이 임시 저장되었습니다. 저장 버튼을 눌러주세요.');
}
function cancelCommonValuesCellEdit(cell) {
    const originalContent = cell.getAttribute('data-original-content');
    cell.classList.remove('editing-cell');
    cell.removeAttribute('data-original-content');
    
    // block-wrap에 원래 내용 복원
    const blockWrap = cell.querySelector('.block-wrap');
    if (blockWrap) {
        blockWrap.innerHTML = originalContent.replace(/\n/g, '<br>');
    } else {
        cell.textContent = originalContent;
    }
    
    // 편집 모드 상태에 따라 셀 클래스 및 이벤트 리스너 복원
    if (isEditModeCommonValues) {
        cell.classList.add('editable-cell');
        cell.style.cursor = 'pointer';
        cell.style.position = 'relative';
        // 셀의 id에서 subjectType과 valueKey 추출
        const cellId = cell.id;
        const match = cellId.match(/commonValues-cell-([^-]+)-value([123])/);
        if (match) {
            const subjectType = match[1];
            const valueKey = 'value' + match[2];
            cell.onclick = function(e) {
                startCommonValuesCellEdit(cell, subjectType, valueKey);
            };
        }
    } else {
        cell.classList.remove('editable-cell');
        cell.style.cursor = '';
        cell.style.position = '';
        cell.onclick = null;
    }
    
    // 셀 편집 완료 플래그 해제
    isCommonValuesCellEditing = false;
    
    // 같은 행의 다른 셀들이 영향을 받지 않도록 확인
    // 같은 subjectType의 다른 value 셀들이 편집 중이 아닌지 확인
    const cellId = cell.id;
    const match = cellId.match(/commonValues-cell-([^-]+)-value([123])/);
    if (match) {
        const subjectType = match[1];
        const valueKeys = ['value1', 'value2', 'value3'];
        let otherCellsEditing = false;
        
        valueKeys.forEach(key => {
            const otherCell = document.getElementById(`commonValues-cell-${subjectType}-${key}`);
            if (otherCell && otherCell.classList.contains('editing-cell')) {
                otherCellsEditing = true;
            }
        });
        
        // 다른 셀이 편집 중이 아니면 전체 테이블 렌더링 방지
        if (!otherCellsEditing) {
            // 셀 편집 완료 후 전체 테이블 렌더링을 방지하기 위해 플래그 설정
            isCommonValuesCellEditing = false;
            
            // 다른 셀들의 내용을 보존하기 위해 데이터를 업데이트
            valueKeys.forEach(key => {
                const otherCell = document.getElementById(`commonValues-cell-${subjectType}-${key}`);
                if (otherCell) {
                    const wrap = otherCell.querySelector('.block-wrap');
                    if (wrap) {
                        const existingContent = wrap.innerHTML.trim();
                        if (existingContent) {
                            // 기존 내용을 데이터에 저장
                            if (!commonValuesCellTexts[subjectType]) {
                                commonValuesCellTexts[subjectType] = {};
                            }
                            const textContent = existingContent.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '');
                            commonValuesCellTexts[subjectType][key] = textContent;
                        }
                    }
                }
            });
            
            // 임시 저장소에도 다른 셀들의 내용을 저장
            if (!tempCommonValuesCellTexts[subjectType]) {
                tempCommonValuesCellTexts[subjectType] = {};
            }
            valueKeys.forEach(key => {
                const otherCell = document.getElementById(`commonValues-cell-${subjectType}-${key}`);
                if (otherCell) {
                    const wrap = otherCell.querySelector('.block-wrap');
                    if (wrap) {
                        const existingContent = wrap.innerHTML.trim();
                        if (existingContent) {
                            const textContent = existingContent.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, '');
                            tempCommonValuesCellTexts[subjectType][key] = textContent;
                        }
                    }
                }
            });
        }
    }
}
