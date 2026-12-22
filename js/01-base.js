// app.js

// Firebase 설정
const firebaseConfig = {
    apiKey: "AIzaSyAK6GWqYbhv19jTgzVxzXNRdVODFtLMKCA",
    authDomain: "uosmatrix.firebaseapp.com",
    databaseURL: "https://uosmatrix-default-rtdb.firebaseio.com",
    projectId: "uosmatrix",
    storageBucket: "uosmatrix.firebasestorage.app",
    messagingSenderId: "208876542369",
    appId: "1:208876542369:web:a50a4d20468bfb4c8b13e0"
};


// 🔧 vis-network 폰트 호환성을 위한 전역 안전 함수
window.sanitizeVisNetworkFont = function(fontObj) {
    // 기본 vis-network 호환 폰트 속성
    const defaultFont = {
        color: '#343a40',
        size: 14,
        face: 'arial',
        background: 'none',
        strokeWidth: 0,
        strokeColor: '#ffffff'
    };
    
    if (!fontObj || typeof fontObj !== 'object') {
        return { ...defaultFont };
    }
    
    // vis-network이 요구하는 모든 속성을 명시적으로 설정
    return {
        color: (fontObj.color && typeof fontObj.color === 'string') ? fontObj.color : defaultFont.color,
        size: (fontObj.size && typeof fontObj.size === 'number' && fontObj.size > 0) ? fontObj.size : defaultFont.size,
        face: (fontObj.face && typeof fontObj.face === 'string') ? fontObj.face : defaultFont.face,
        background: (fontObj.background && typeof fontObj.background === 'string') ? fontObj.background : defaultFont.background,
        strokeWidth: (fontObj.strokeWidth && typeof fontObj.strokeWidth === 'number') ? fontObj.strokeWidth : defaultFont.strokeWidth,
        strokeColor: (fontObj.strokeColor && typeof fontObj.strokeColor === 'string') ? fontObj.strokeColor : defaultFont.strokeColor
    };
};

// 🛡️ vis-network DataSet 인터셉션 시스템 - 모든 노드 데이터를 자동으로 검증/수정
window.createSafeVisNetworkDataSet = function(initialData = []) {
    // 원본 DataSet 생성
    const dataSet = new vis.DataSet();
    
    // 노드 데이터 sanitization 함수
    const sanitizeNodeData = (nodeData) => {
        if (!nodeData || typeof nodeData !== 'object') return nodeData;
        
        const sanitizedData = { ...nodeData };
        
        // font 속성이 있으면 sanitize
        if (sanitizedData.font) {
            sanitizedData.font = window.sanitizeVisNetworkFont(sanitizedData.font);
        }
        
        return sanitizedData;
    };
    
    // 원본 메서드들 저장
    const originalAdd = dataSet.add.bind(dataSet);
    const originalUpdate = dataSet.update.bind(dataSet);
    const originalUpdateOnly = dataSet.updateOnly.bind(dataSet);
    
    // add 메서드 오버라이드
    dataSet.add = function(data, senderId) {
        let sanitizedData = data;
        
        if (Array.isArray(data)) {
            sanitizedData = data.map(sanitizeNodeData);
        } else if (data && typeof data === 'object') {
            sanitizedData = sanitizeNodeData(data);
        }
        
        return originalAdd(sanitizedData, senderId);
    };
    
    // update 메서드 오버라이드
    dataSet.update = function(data, senderId) {
        let sanitizedData = data;
        
        if (Array.isArray(data)) {
            sanitizedData = data.map(sanitizeNodeData);
        } else if (data && typeof data === 'object') {
            sanitizedData = sanitizeNodeData(data);
        }
        
        return originalUpdate(sanitizedData, senderId);
    };
    
    // updateOnly 메서드 오버라이드
    dataSet.updateOnly = function(data, senderId) {
        let sanitizedData = data;
        
        if (Array.isArray(data)) {
            sanitizedData = data.map(sanitizeNodeData);
        } else if (data && typeof data === 'object') {
            sanitizedData = sanitizeNodeData(data);
        }
        
        return originalUpdateOnly(sanitizedData, senderId);
    };
    
    // 초기 데이터가 있으면 추가
    if (initialData && initialData.length > 0) {
        dataSet.add(initialData);
    }
    
    return dataSet;
};

// 🔧 네트워크 생성 후 폰트 속성 일괄 검증 및 수정
// 🛡️ 네트워크 데이터 무결성 검증 및 복구 함수
window.validateNetworkDataIntegrity = function(network, autoRepair = true) {
    if (!network || !network.body || !network.body.data) {
        return false;
    }
    
    try {
        const nodes = network.body.data.nodes;
        const edges = network.body.data.edges;
        
        if (!nodes || !edges) {
            return false;
        }
        
        // 노드 무결성 검사
        const nodeIds = new Set();
        const invalidNodes = [];
        
        for (let nodeId of nodes.getIds()) {
            const node = nodes.get(nodeId);
            if (!node || node.id === undefined) {
                invalidNodes.push(nodeId);
            } else {
                nodeIds.add(node.id);
            }
        }
        
        // 손상된 노드 제거
        if (autoRepair && invalidNodes.length > 0) {
            nodes.remove(invalidNodes);
        }
        
        // 엣지 무결성 검사 및 복구
        const invalidEdges = [];
        
        for (let edgeId of edges.getIds()) {
            const edge = edges.get(edgeId);
            if (!edge || edge.from === undefined || edge.to === undefined) {
                invalidEdges.push(edgeId);
                continue;
            }
            
            // 엣지가 참조하는 노드 존재 여부 확인
            if (!nodeIds.has(edge.from) || !nodeIds.has(edge.to)) {
                invalidEdges.push(edgeId);
            }
        }
        
        // 손상된 엣지 제거
        if (autoRepair && invalidEdges.length > 0) {
            edges.remove(invalidEdges);
        }
        
        const hasInvalidData = invalidNodes.length > 0 || invalidEdges.length > 0;
        
        if (hasInvalidData && !autoRepair) {
            return false;
        }
        
        // 무결성 검사 완료
        return true;
        
    } catch (error) {
        return false;
    }
};

window.validateAndFixNetworkFonts = function(network) {
    if (!network || !network.body || !network.body.data || !network.body.data.nodes) {
        return;
    }
    
    try {
        const allNodes = network.body.data.nodes.get();
        const nodesToUpdate = [];
        
        allNodes.forEach(node => {
            if (node.font) {
                const sanitizedFont = window.sanitizeVisNetworkFont(node.font);
                // 원래 폰트와 다르면 업데이트 필요
                if (JSON.stringify(node.font) !== JSON.stringify(sanitizedFont)) {
                    nodesToUpdate.push({
                        id: node.id,
                        font: sanitizedFont
                    });
                }
            }
        });
        
        // 일괄 업데이트
        if (nodesToUpdate.length > 0) {
            network.body.data.nodes.update(nodesToUpdate);
        }
    } catch (error) {
    }
};

// vis-network 오류 복구 시스템 제거 - vis-network 자체 처리에 맡김
window.setupNetworkErrorRecovery = function(network) {
    // 제거됨 - vis-network 자체 오류 처리 사용
};

// 전역 vis-network 오류 방지 시스템 제거 - vis-network 자체 처리에 맡김
window.setupGlobalVisNetworkErrorPrevention = function() {
    // 제거됨 - vis-network 자체 오류 처리 사용
};


// Firebase 초기화
let db;
let firebaseInitialized = false;
let isOnline = navigator.onLine;

// Firebase 초기화 및 데이터베이스 연결
function initializeFirebase() {
    try {
        if (typeof firebase !== 'undefined') {
            // Firebase 앱이 이미 초기화되었는지 확인
            if (!firebase.apps.length) {
                firebase.initializeApp(firebaseConfig);
            } else {
                firebase.app(); // 이미 초기화된 앱 사용
            }
            db = firebase.database();
            firebaseInitialized = true;
            
            // 연결 상태 모니터링
            const connectedRef = db.ref('.info/connected');
            connectedRef.on('value', function(snap) {
                if (snap.val() === true) {
                    isOnline = true;
                    showConnectionStatus('온라인', 'success');
                    // 접속만으로는 아무것도 쓰지 않는다. (메모리의 옛 데이터가 남의 수정을 덮어쓰는 문제 방지)
                } else {
                    isOnline = false;
                    showConnectionStatus('오프라인', 'warning');
                }
            });
        } else {
            firebaseInitialized = false;
            showConnectionStatus('Firebase SDK 로드 실패', 'error');
        }
    } catch (error) {
        firebaseInitialized = false;
        showConnectionStatus('Firebase 초기화 실패', 'error');
    }
}

// 연결 상태 표시
function showConnectionStatus(status, type) {
    const statusElement = document.getElementById('connectionStatus');
    if (!statusElement) {
        const statusDiv = document.createElement('div');
        statusDiv.id = 'connectionStatus';
        statusDiv.style.position = 'fixed';
        statusDiv.style.top = '10px';
        statusDiv.style.right = '10px';
        statusDiv.style.padding = '8px 16px';
        statusDiv.style.borderRadius = '4px';
        statusDiv.style.zIndex = '10000';
        statusDiv.style.fontSize = '12px';
        statusDiv.style.fontWeight = 'bold';
        document.body.appendChild(statusDiv);
    }
    
    const element = document.getElementById('connectionStatus');
    element.textContent = `🌐 ${status}`;
    
    if (type === 'success') {
        element.style.backgroundColor = '#d4edda';
        element.style.color = '#155724';
        element.style.border = '1px solid #c3e6cb';
    } else if (type === 'warning') {
        element.style.backgroundColor = '#fff3cd';
        element.style.color = '#856404';
        element.style.border = '1px solid #ffeaa7';
    } else if (type === 'error') {
        element.style.backgroundColor = '#f8d7da';
        element.style.color = '#721c24';
        element.style.border = '1px solid #f5c6cb';
    }
    
    // 3초 후 자동으로 숨기기 (성공 상태는 제외)
    if (type !== 'success') {
        setTimeout(() => {
            if (element) element.style.display = 'none';
        }, 3000);
    }
}

// Firebase 쓰기 공통 처리: 성공했을 때만 정상 반환하고, 실패하면 이유를 담아 예외를 던진다.
const FIREBASE_WRITE_TIMEOUT_MS = 15000;

async function runFirebaseWrite(write) {
    if (!firebaseInitialized) throw new Error('데이터베이스에 연결되지 않았습니다.');
    if (!isOnline) throw new Error('인터넷 연결이 끊겨 있습니다.');
    let timer;
    const timeout = new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('서버 응답이 없습니다. 저장되었는지 확인할 수 없으니 새로고침 전에 다시 저장해주세요.')), FIREBASE_WRITE_TIMEOUT_MS);
    });
    try {
        await Promise.race([write(), timeout]);
    } catch (error) {
        const text = `${error && error.code || ''} ${error && error.message || ''}`;
        if (/permission[_ ]denied/i.test(text)) {
            throw new Error('편집 권한이 없습니다. 편집을 끝냈다가 비밀번호를 다시 입력해주세요.');
        }
        throw error;
    } finally {
        clearTimeout(timer);
    }
}

// Firebase에 데이터 저장 (실패 시 예외)
function saveDataToFirebase(path, data) {
    return runFirebaseWrite(() => db.ref(path).set(data));
}

// 여러 경로를 한 번에 저장 (전부 성공하거나 전부 실패)
function updateFirebase(changes) {
    return runFirebaseWrite(() => db.ref().update(changes));
}

// Firebase에서 데이터 로드 (실패 시 예외 — 빈 데이터로 오해해 덮어쓰는 일을 막는다)
async function loadDataFromFirebase(path) {
    if (!firebaseInitialized) throw new Error('데이터베이스에 연결되지 않았습니다.');
    const snapshot = await db.ref(path).once('value');
    return snapshot.val();
}

// 서버의 버전 목록을 배열로 읽기
async function loadServerVersionList() {
    const list = await loadDataFromFirebase('versionList');
    return list ? Object.values(list).filter(Boolean) : [];
}

// Firebase 경로에 쓸 수 없는 글자 검사
function getVersionNameError(name) {
    if (!name) return '버전 이름을 입력해주세요.';
    if (/[.#$\[\]\/\x00-\x1f\x7f]/.test(name)) return '버전 이름에는 . # $ [ ] / 를 쓸 수 없습니다.\n예: 2026.1안 → 2026-1안';
    return '';
}

// Firebase에서 모든 데이터 로드
async function loadAllDataFromFirebase() {
    if (!firebaseInitialized) {
        return false;
    }
    
    
    try {
        // 버전 목록 로드
        const versionList = await loadDataFromFirebase('versionList');
        if (versionList && Array.isArray(versionList)) {
            
            // 각 버전 데이터를 개별적으로 로드
            versions = {};
            for (const versionName of versionList) {
                const versionData = await loadDataFromFirebase(`versions/${versionName}`);
                if (versionData) {
                    versions[versionName] = versionData;
                }
            }
            
            // 로컬 스토리지 사용 안 함
        } else {
            // 기존 방식으로 전체 버전 데이터 로드 시도
            const firebaseVersions = await loadDataFromFirebase('versions');
            if (firebaseVersions) {
                versions = firebaseVersions;
            }
        }
        
        // 현재 버전 로드
        const firebaseCurrentVersion = await loadDataFromFirebase('currentVersion');
        if (firebaseCurrentVersion) {
            currentVersion = firebaseCurrentVersion;
        }
        
        // 버전 순서 로드
        const firebaseVersionOrder = await loadDataFromFirebase('versionOrder');
        if (firebaseVersionOrder && Array.isArray(firebaseVersionOrder)) {
            // versionOrder는 메모리에만 유지, localStorage 사용하지 않음
            window.versionOrder = firebaseVersionOrder;
        }
        
        // 설정 데이터 로드
        const firebaseDesignSettings = await loadDataFromFirebase('settings/design');
        if (firebaseDesignSettings) {
            designSettings = firebaseDesignSettings;
        }
        
        // 제목들은 버전 데이터에서 관리됨 - localStorage 사용하지 않음
        
        showToast('클라우드에서 데이터를 불러왔습니다.');
        return true;
        
    } catch (error) {
        showToast('클라우드 데이터 로드에 실패했습니다.');
        return false;
    }
}

// 전역 변수
let editingIndex = -1;

// 화살표 스타일 설정 (기본값: 'straight-curve')
let arrowStyle = 'straight-curve';
let filteredCourses = null;
let isEditMode = false;
let isEditModeMatrix = false;
let isEditModeCurriculum = false;
let showChangesModeMatrix = true; // 매트릭스 탭 보기 모드 (true: 변경사항 표시, false: 변경사항 적용)
let deletedCoursesData = {}; // 삭제된 과목들의 전체 데이터 저장 (속성 유지용)
let editingDeletedCourseId = null; // 현재 편집 중인 삭제된 과목의 ID
let designSettings = {
    tableBgColor: '#ffffff',
    headerBgColor: '#2c3e50',
    headerTextColor: '#ffffff',
    borderColor: '#dee2e6',
    fontSize: '14px',
    fontFamily: "'Noto Sans KR', sans-serif",
    rowHeight: '50px',
    cellPadding: '12px',
    borderWidth: '1px',
    hoverEffect: 'background'
};

// 정렬 관련 전역 변수
let currentSortColumn = null;
let currentSortDirection = 'asc';

// 매트릭스 필터링 관련 전역 변수
let filteredMatrixCourses = null;

// 교과목 데이터 (초기값)
let courses = [];

// 이수모형 버전 관리 변수


// 수행평가 매트릭스 데이터
// 구조: { "교과목명": [18개 컬럼의 값 배열] }
// 값 의미: 0=없음, 0.5=◐(부분), 1=●(완전)
// 컬럼 순서: 18개 수행평가 기준 (0~17 인덱스)
let matrixData = {};

// 수행평가 기준 배열
const performanceCriteria = [
    'PO1', 'PO2', 'PO3', 'PO4',  // 건축적 사고 (0-3)
    'PO5', 'PO6', 'PO7', 'PO8', 'PO9', 'PO10', 'PO11',  // 설계 (4-10)
    'PO12', 'PO13', 'PO14', 'PO15', 'PO16',  // 기술 (11-15)
    'PO17', 'PO18'  // 실무 (16-17)
];

// --- 전역 변수 추가 ---
let curriculumCellTexts = {};

// 공통가치대응 편집 모드 전역 변수
let isEditModeCommonValues = false;

// 공통가치대응 셀 편집 중인지 확인하는 전역 변수
let isCommonValuesCellEditing = false;

// 전체 버전 관리 변수
let currentVersion = '기본';
let versions = {};

// 변경 이력 저장
let changeHistory = [];

// --- 실시간 변경 요약용 초기 상태 저장 변수 ---
let initialCourses = [];
let initialMatrixData = {};

// 전역 placeholder 추적 변수
let currentDragPlaceholder = null;

// 모든 placeholder 제거 함수
function clearAllPlaceholders() {
    // 모든 drag-preview-block 제거
    document.querySelectorAll('.drag-preview-block').forEach(block => {
        block.remove();
    });
    
    // 드래그 인디케이터 제거
    const indicator = document.querySelector('.drag-preview-indicator');
    if (indicator) {
        indicator.remove();
    }
    
    // 모든 블록 스타일 초기화
    document.querySelectorAll('.course-block').forEach(block => {
        block.style.transform = '';
        block.style.transition = '';
        block.style.boxShadow = '';
        block.style.opacity = '';
        block.style.border = '';
        block.style.background = '';
    });
    
    // 드롭 위치 데이터 및 initialized 플래그 초기화
    document.querySelectorAll('.block-wrap').forEach(wrap => {
        delete wrap.dataset.dropTarget;
        delete wrap.dataset.dropPosition;
        delete wrap.dataset.initialized;
    });
    
    currentDragPlaceholder = null;
}

// 학년학기 표시 형식 변환 함수
function formatYearSemester(yearSemester) {
    if (!yearSemester) return '';
    
    // 이미 간단한 형식인지 확인 (예: "4-1", "4-2", "4-1/2")
    if (yearSemester.match(/^\d+-(1|2|1\/2|계절|구분없음)$/)) {
        // "1,2"를 "1/2"로 변환
        if (yearSemester.includes('-1,2')) {
            return yearSemester.replace('-1,2', '-1/2');
        }
        return yearSemester;
    }
    
    // "학년" 포함 형식 변환 (예: "4학년-1학기" → "4-1")
    if (yearSemester.includes('학년')) {
        const yearMatch = yearSemester.match(/(\d+)학년/);
        if (yearMatch) {
            const year = yearMatch[1];
            if (yearSemester.includes('1학기')) {
                return `${year}-1`;
            } else if (yearSemester.includes('2학기')) {
                return `${year}-2`;
            } else if (yearSemester.includes('계절')) {
                return `${year}-계절`;
            } else if (yearSemester.includes('구분없음') || !yearSemester.includes('학기')) {
                return `${year}-1/2`;
            }
        }
    }
    
    // 기존 형식 (예: "1-1", "2-2", "3-계절" 등) 처리
    const parts = yearSemester.split('-');
    if (parts.length === 2) {
        const year = parts[0];
        const semester = parts[1];
        
        if (semester === '구분없음') {
            return `${year}-1/2`;
        } else if (semester === '1,2') {
            return `${year}-1/2`;
        }
    }
    
    return yearSemester;
}

// --- 실시간 변경 요약(diff) 함수 ---
function getCurrentDiffSummary() {
    const summary = [];
    // id 기준 매핑
    const initialMap = {};
    initialCourses.forEach(c => { if (c.id) initialMap[c.id] = c; });
    const currentMap = {};
    courses.forEach(c => { if (c.id) currentMap[c.id] = c; });
    // 추가: 현재에만 있는 id
    for (const id in currentMap) {
        if (!initialMap[id]) {
            summary.push({ type: '추가', course: currentMap[id] });
        }
    }
    // 삭제: 초기상태에만 있는 id (deletedCoursesData에서 최신 데이터 사용)
    for (const id in initialMap) {
        if (!currentMap[id]) {
            // deletedCoursesData에 저장된 최신 데이터가 있으면 사용, 없으면 initialMap 사용
            let courseData = deletedCoursesData[id] || initialMap[id];
            
            // deletedCoursesData에 없으면 추가하고 matrixValues 초기화
            if (!deletedCoursesData[id]) {
                courseData = JSON.parse(JSON.stringify(initialMap[id]));
                // 매트릭스 데이터 확인 및 초기화
                if (matrixData[courseData.courseName]) {
                    courseData.matrixValues = [...matrixData[courseData.courseName]];
                } else {
                    courseData.matrixValues = new Array(18).fill(0);
                }
                deletedCoursesData[id] = courseData;
                // localStorage에 저장
                localStorage.setItem('deletedCoursesData', JSON.stringify(deletedCoursesData));
            }
            
            summary.push({ type: '삭제', course: courseData });
        }
    }
    // 수정: id가 모두 있는 경우 속성 비교
    for (const id in currentMap) {
        if (initialMap[id]) {
            const before = initialMap[id];
            const after = currentMap[id];
            const fields = ['yearSemester','courseNumber','courseName','credits','category','isRequired','professor','description'];
            const changes = [];
            fields.forEach(field => {
                if ((before[field]||'') !== (after[field]||'')) {
                    changes.push({ field, before: before[field], after: after[field] });
                }
            });
            if (changes.length > 0) {
                summary.push({ type: '수정', course: after, changes });
            }
        }
    }
    
    // 매트릭스 변경사항 추가
    // 현재 courses에 있는 모든 과목의 매트릭스 데이터를 초기 데이터와 비교
    courses.forEach(course => {
        const courseName = course.courseName;
        const currentMatrix = matrixData[courseName] || new Array(18).fill(0);
        const initialMatrix = initialMatrixData[courseName] || new Array(18).fill(0);
        
        const matrixChanges = [];
        for (let i = 0; i < 18; i++) {
            if (currentMatrix[i] !== initialMatrix[i]) {
                const criteriaName = performanceCriteria[i];
                const oldValueText = (initialMatrix[i] === 1 || initialMatrix[i] === 2) ? '●' : 
                                    initialMatrix[i] === 0.5 ? '◐' : '없음';
                const newValueText = (currentMatrix[i] === 1 || currentMatrix[i] === 2) ? '●' : 
                                    currentMatrix[i] === 0.5 ? '◐' : '없음';
                
                matrixChanges.push({
                    field: criteriaName,
                    before: oldValueText,
                    after: newValueText,
                    colIndex: i,
                    oldValue: initialMatrix[i],
                    newValue: currentMatrix[i]
                });
            }
        }
        
        if (matrixChanges.length > 0) {
            // 이미 수정으로 등록된 과목인지 확인
            const existingModification = summary.find(item => 
                item.type === '수정' && item.course.id === course.id
            );
            
            if (existingModification) {
                // 기존 수정 항목에 매트릭스 변경사항 추가
                existingModification.matrixChanges = matrixChanges;
            }
            // 매트릭스만 변경된 경우는 따로 표시하지 않음 (확정 후에는 기록 불필요)
        }
    });
    
    // 정렬: 수정 → 추가 → 삭제 순서로 표시
    summary.sort((a, b) => {
        const typeOrder = { '수정': 1, '추가': 2, '삭제': 3 };
        const orderA = typeOrder[a.type] || 999;
        const orderB = typeOrder[b.type] || 999;
        
        if (orderA !== orderB) {
            return orderA - orderB;
        }
        
        // 같은 타입 내에서는 교과목명 알파벳 순
        const nameA = a.course.courseName || '';
        const nameB = b.course.courseName || '';
        return nameA.localeCompare(nameB, 'ko-KR');
    });
    
    return summary;
}

function loadChangeHistory() {
    const saved = localStorage.getItem('changeHistory');
    if (saved) changeHistory = JSON.parse(saved);
}
function saveChangeHistory() {
    localStorage.setItem('changeHistory', JSON.stringify(changeHistory));
}

function addChangeHistory(type, courseName, changes) {
    const entry = {
        timestamp: new Date().toLocaleString('ko-KR'),
        type,
        courseName,
        changes
    };
    changeHistory.unshift(entry); // 최신순
    saveChangeHistory();
    renderChangeHistoryPanel();
}

// 교과목 수정/삭제/추가/이동 함수에 아래와 같이 삽입 예시:
// addChangeHistory('수정', course.courseName, [{field: '학점', before: 2, after: 3}]);

// 변경 이력 패널 토글
function toggleChangeHistoryPanel() {
    const panel = document.getElementById('changeHistoryPanel');
    if (panel.style.display === 'none' || panel.style.display === '') {
        panel.style.display = 'block';
        // 크기조절 자연스럽게: right 고정 해제, left 지정
        panel.style.right = 'auto';
        panel.style.left = 'calc(100vw - 440px)'; // 적당히 오른쪽에 위치
        renderChangeHistoryPanel();
    } else {
        panel.style.display = 'none';
    }
}

// 변경 이력 패널 렌더링
function renderChangeHistoryPanel() {
    const panelList = document.getElementById('changeHistoryPanelList');
    const actionsDiv = document.getElementById('changeHistoryActions');
    if (!panelList) return;
    
    let diffSummary = restoredVersionChangeHistory || getCurrentDiffSummary() || [];
    if (restoredVersionChangeHistory) {
        restoredVersionChangeHistory = null;
    }
    
    // tempMatrixChangeHistory의 임시 매트릭스 수정 항목들을 diffSummary 형식으로 변환하여 추가
    if (tempMatrixChangeHistory && tempMatrixChangeHistory.length > 0) {
        // 과목별로 그룹화
        const groupedByCourseName = {};
        tempMatrixChangeHistory.forEach(item => {
            if (!groupedByCourseName[item.courseName]) {
                groupedByCourseName[item.courseName] = {
                    courseName: item.courseName,
                    courseId: item.courseId,
                    changes: [],
                    timestamp: item.timestamp
                };
            }
            // 해당 과목의 변경사항 추가
            groupedByCourseName[item.courseName].changes.push(...item.changes);
            // 가장 최근 타임스탬프 사용
            if (item.timestamp > groupedByCourseName[item.courseName].timestamp) {
                groupedByCourseName[item.courseName].timestamp = item.timestamp;
            }
        });
        
        // 그룹화된 항목들을 diffSummary에 추가
        Object.values(groupedByCourseName).forEach(groupedItem => {
            const course = courses.find(c => c.courseName === groupedItem.courseName);
            if (course) {
                // 변경사항을 colIndex 기준으로 정렬 (PO 순서대로)
                groupedItem.changes.sort((a, b) => {
                    // colIndex가 있으면 그것으로 정렬
                    if (a.colIndex !== undefined && b.colIndex !== undefined) {
                        return a.colIndex - b.colIndex;
                    }
                    // field 이름으로 정렬 (PO1, PO2, ... PO18)
                    const aNum = parseInt(a.field.replace(/[^0-9]/g, ''));
                    const bNum = parseInt(b.field.replace(/[^0-9]/g, ''));
                    return aNum - bNum;
                });
                
                diffSummary.push({
                    type: '매트릭스 수정 (임시)',
                    course: course,
                    changes: groupedItem.changes,
                    timestamp: groupedItem.timestamp,
                    isTemp: true
                });
            }
        });
    }
    
    // 확정된 매트릭스 수정은 표시하지 않음 (주석 처리)
    // changeHistory의 매트릭스 수정 항목들은 표시하지 않음
    
    if (!diffSummary || diffSummary.length === 0) {
        panelList.innerHTML = "<li style='text-align:center; color:#888; padding:12px 0;'>변경 이력이 없습니다.</li>";
        // 확정 버튼 숨기기
        if (actionsDiv) actionsDiv.style.display = 'none';
        return;
    }
    
    // 변경사항이 있으면 확정 버튼 표시
    if (actionsDiv) actionsDiv.style.display = 'block';
    
    
    const fieldMap = {
        yearSemester: '학년학기',
        courseNumber: '과목번호',
        courseName: '교과목명',
        credits: '학점',
        category: '구분',
        isRequired: '필수여부',
        professor: '담당교수',
        description: '설명',
        '학년학기': '학년학기',
    };
    panelList.innerHTML = diffSummary.map((entry, idx) => {
        let summary = '';
        if (entry.type === '추가') {
            summary = `<b>${entry.course.courseName}</b> 추가 ${entry.course.yearSemester || ''}`;
        } else if (entry.type === '삭제') {
            summary = `<b>${entry.course.courseName}</b> 삭제`;
        } else if (entry.type === '매트릭스 수정 (임시)') {
            summary = `<b>${entry.course.courseName}</b> `;
            summary += entry.changes.map(c => {
                const field = c.field || '';
                const before = (c.before+"").length > 20 ? (c.before+"").slice(0,20)+"..." : c.before;
                const after = (c.after+"").length > 20 ? (c.after+"").slice(0,20)+"..." : c.after;
                return `<span style='color:#ff9800;'>${field}</span>: <span style='color:#888'>${before}</span>→<span style='color:#ff9800;'>${after}</span>`;
            }).join(', ');
        } else if (entry.type === '수정') {
            summary = `<b>${entry.course.courseName}</b> `;
            summary += entry.changes.map(c => {
                const field = fieldMap[c.field] || c.field;
                const before = (c.before+"").length > 12 ? (c.before+"").slice(0,12)+"..." : c.before;
                const after = (c.after+"").length > 12 ? (c.after+"").slice(0,12)+"..." : c.after;
                return `<span style='color:#1976d2;'>${field}</span>: <span style='color:#888'>${before}</span>→<span style='color:#1976d2'>${after}</span>`;
            }).join(', ');
        }
        const displayType = entry.type === '매트릭스 수정 (임시)' ? 'SPC' : entry.type;
        return `<li data-idx='${idx}'>
            <span class=\"change-history-type ${entry.type.replace(/[\s()]/g, '-')}\">${displayType}</span>
            <span class=\"change-history-summary\">${summary}</span>
            <button class='change-history-apply-btn' title='이 변경 적용'>&#10003;</button>
            <button class='change-history-delete-btn' title='이 변경 되돌리기'>&times;</button>
        </li>`;
    }).join('');
    
    // X(취소) 버튼 이벤트
    const delBtns = panelList.querySelectorAll('.change-history-delete-btn');
    delBtns.forEach(btn => {
        btn.onclick = function(e) {
            const idx = parseInt(btn.parentElement.getAttribute('data-idx'));
            handleChangeHistoryDelete(diffSummary[idx]);
        };
    });
    // ✔(적용) 버튼 이벤트
    const applyBtns = panelList.querySelectorAll('.change-history-apply-btn');
    applyBtns.forEach(btn => {
        btn.onclick = function(e) {
            const idx = parseInt(btn.parentElement.getAttribute('data-idx'));
            handleChangeHistoryApply(diffSummary[idx]);
        };
    });
}

// diff 항목 적용(확정) 처리
function handleChangeHistoryApply(entry) {
    if (!requireEditor()) return;
    if (!entry) return;
    
    // 공통가치대응 표의 셀 데이터 보존
    const currentCommonValuesData = collectCommonValuesTableData();
    
    if (entry.type === '수정') {
        // 수정: 해당 교과목의 변경 필드들을 after 값으로 확정
        const course = courses.find(c => c.id === entry.course.id);
        if (course) {
            entry.changes.forEach(c => {
                course[c.field] = c.after;
            });
        }
        
        // initialCourses에서 해당 교과목 찾기
        let initialCourse = initialCourses.find(c => c.id === entry.course.id);
        
        // initialCourses에 없으면 추가
        if (!initialCourse) {
            initialCourse = JSON.parse(JSON.stringify(entry.course));
            initialCourses.push(initialCourse);
        }
        
        // initialCourses의 해당 교과목도 after 값으로 업데이트
        entry.changes.forEach(c => {
            initialCourse[c.field] = c.after;
        });
        
    } else if (entry.type === '추가') {
        // 추가: 해당 교과목을 initialCourses에 추가(확정)
        const exists = initialCourses.find(c => c.id === entry.course.id);
        if (!exists) initialCourses.push(JSON.parse(JSON.stringify(entry.course)));
    } else if (entry.type === '삭제') {
        // 삭제: initialCourses에서 해당 교과목 제거(확정)
        const idx = initialCourses.findIndex(c => c.id === entry.course.id);
        if (idx !== -1) initialCourses.splice(idx, 1);
    } else if (entry.type === '매트릭스 수정 (임시)') {
        // 매트릭스 수정 (임시): 현재 매트릭스 데이터를 초기 데이터로 확정
        if (entry.course && entry.course.courseName) {
            if (!initialMatrixData[entry.course.courseName]) {
                initialMatrixData[entry.course.courseName] = new Array(18).fill(0);
            }
            // 현재 matrixData의 값을 initialMatrixData로 복사
            if (matrixData[entry.course.courseName]) {
                initialMatrixData[entry.course.courseName] = [...matrixData[entry.course.courseName]];
            }
        }
        // 임시 변경이력에서 해당 항목 제거
        tempMatrixChangeHistory = tempMatrixChangeHistory.filter(item => 
            !(item.courseId === entry.course.id)
        );
    }
    
    // changeHistory 배열은 사용하지 않음 (getCurrentDiffSummary()가 실시간으로 계산)
    
    // UI 갱신
    commonValuesCellTexts = currentCommonValuesData;
    renderChangeHistoryPanel();
    renderCurriculumTable();
    renderCourses();
    renderMatrix();  // 매트릭스 테이블도 즉시 갱신
    if (document.getElementById('commonValues')?.classList.contains('active')) {
        renderCommonValuesTable();
    }
    updateStats();
    
}

// diff 항목 삭제(되돌리기) 처리
function handleChangeHistoryDelete(entry) {
    if (!requireEditor()) return;
    if (!entry) return;
    
    // 공통가치대응 표의 셀 데이터 보존
    const currentCommonValuesData = collectCommonValuesTableData();
    
    if (entry.type === '수정') {
        // 수정: 해당 교과목의 변경 필드들을 before 값으로 롤백
        const course = courses.find(c => c.id === entry.course.id);
        if (course) {
            entry.changes.forEach(c => {
                course[c.field] = c.before;
            });
        }
    } else if (entry.type === '추가') {
        // 추가: 해당 교과목 삭제
        const idx = courses.findIndex(c => c.id === entry.course.id);
        if (idx !== -1) courses.splice(idx, 1);
    } else if (entry.type === '삭제') {
        // 삭제: 초기 상태의 교과목을 복원
        const orig = initialCourses.find(c => c.id === entry.course.id);
        if (orig) courses.push(JSON.parse(JSON.stringify(orig)));
    } else if (entry.type === '매트릭스 수정 (임시)') {
        // 매트릭스 수정 (임시): 해당 변경사항을 초기 값으로 되돌림
        if (entry.course && entry.course.courseName && entry.changes && entry.changes[0]) {
            const change = entry.changes[0];
            const colIndex = change.colIndex;
            const oldValue = change.oldValue;
            
            // matrixData를 원래 값으로 되돌림
            if (!matrixData[entry.course.courseName]) {
                matrixData[entry.course.courseName] = new Array(18).fill(0);
            }
            matrixData[entry.course.courseName][colIndex] = oldValue;
            
            // tempMatrixData도 되돌림
            if (tempMatrixData[entry.course.courseName]) {
                tempMatrixData[entry.course.courseName][colIndex] = oldValue;
            }
        }
        
        // 임시 변경이력에서 해당 항목 제거
        tempMatrixChangeHistory = tempMatrixChangeHistory.filter(item => 
            !(item.courseId === entry.course.id && 
              item.changes[0].colIndex === entry.changes[0].colIndex)
        );
    }
    
    // 공통가치대응 표의 셀 데이터 복원
    commonValuesCellTexts = currentCommonValuesData;
    
    renderChangeHistoryPanel();
    renderCurriculumTable();
    renderCourses();
    renderMatrix();  // 매트릭스 테이블 즉시 갱신
    // 공통가치대응 탭이 활성화된 경우에만 즉시 렌더링
    const commonValuesTab = document.getElementById('commonValues');
    if (commonValuesTab && commonValuesTab.classList.contains('active')) {
        renderCommonValuesTable();
    }
    updateStats();
}

// 모든 변경사항 확정
function confirmAllChanges() {
    if (!requireEditor()) return;
    if (!confirm('모든 변경사항을 확정하시겠습니까?\n확정 후에는 되돌릴 수 없습니다.')) {
        return;
    }
    
    // 매트릭스 변경사항은 changeHistory에 추가하지 않음 (확정 후에는 기록 불필요)
    
    // 현재 상태를 초기 상태로 설정
    initialCourses = JSON.parse(JSON.stringify(courses));
    ensureCourseIds(initialCourses);
    
    // 매트릭스 초기 상태도 현재 상태로 업데이트 (파란점을 검은점으로 변경)
    initialMatrixData = JSON.parse(JSON.stringify(matrixData));
    
    // 디버그: 확정 후 initialMatrixData와 matrixData가 같은지 확인
    window.matrixDebugLogged = false;  // 디버그 플래그 리셋
    console.log('확정 후 initialMatrixData:', initialMatrixData);
    console.log('확정 후 matrixData:', matrixData);
    console.log('두 데이터가 같은가?', JSON.stringify(initialMatrixData) === JSON.stringify(matrixData));
    
    // 임시 매트릭스 변경이력 초기화
    tempMatrixChangeHistory = [];
    
    // 임시 매트릭스 데이터 초기화
    tempMatrixData = {};
    
    // deletedCoursesData도 초기화
    deletedCoursesData = {};
    localStorage.removeItem('deletedCoursesData');
    
    // 모든 UI 요소 즉시 업데이트
    renderChangeHistoryPanel();
    renderCourses();
    
    // 매트릭스 테이블 업데이트
    renderMatrix();
    renderCurriculumTable();
    
    // 파란색 점들을 검은색으로 직접 변경
    setTimeout(() => {
        // 파란색 인라인 스타일을 가진 모든 요소 찾기
        const allMatrixMarks = document.querySelectorAll('.matrix-mark');
        allMatrixMarks.forEach(mark => {
            // 파란색 스타일이 있으면 제거
            if (mark.style.color === 'rgb(0, 123, 255)' || mark.style.color === '#007bff') {
                mark.style.color = '';  // 인라인 스타일 제거
                mark.classList.remove('matrix-mark-new');
                
                // 카테고리별 색상 클래스 확인 및 추가
                const cell = mark.closest('td');
                if (cell) {
                    const cellIndex = Array.from(cell.parentElement.children).indexOf(cell);
                    const colIndex = cellIndex - 5;  // 첫 5개 컬럼 제외
                    
                    let markClass = '';
                    if (colIndex >= 0 && colIndex <= 3) {
                        markClass = 'matrix-mark-thinking';
                    } else if (colIndex >= 4 && colIndex <= 10) {
                        markClass = 'matrix-mark-design';
                    } else if (colIndex >= 11 && colIndex <= 15) {
                        markClass = 'matrix-mark-tech';
                    } else if (colIndex >= 16 && colIndex <= 17) {
                        markClass = 'matrix-mark-practice';
                    }
                    
                    if (markClass && !mark.classList.contains(markClass)) {
                        mark.classList.add(markClass);
                    }
                }
            }
        });
        
        console.log('파란색 점 제거 완료');
    }, 100);
    
    // 공통가치대응 탭이 활성화된 경우에만 즉시 렌더링
    const commonValuesTab = document.getElementById('commonValues');
    if (commonValuesTab && commonValuesTab.classList.contains('active')) {
        renderCommonValuesTable();
    }
    updateStats();
    
    showToast('모든 변경사항이 확정되었습니다.');
}

// 모든 변경사항 초기화 (원래 상태로 되돌리기)
function resetAllChanges() {
    if (!requireEditor()) return;
    if (!confirm('모든 변경사항을 초기 상태로 되돌리시겠습니까?\n현재 변경사항은 모두 사라집니다.')) {
        return;
    }
    
    // 공통가치대응 표의 셀 데이터 보존
    const currentCommonValuesData = collectCommonValuesTableData();
    
    // 초기 상태로 복원
    courses = JSON.parse(JSON.stringify(initialCourses));
    ensureCourseIds(courses);
    
    // 매트릭스 데이터도 초기 상태로 복원
    matrixData = JSON.parse(JSON.stringify(initialMatrixData));
    
    // 임시 매트릭스 데이터 초기화
    tempMatrixData = {};
    
    // 임시 매트릭스 변경이력 초기화
    tempMatrixChangeHistory = [];
    
    // 공통가치대응 표의 셀 데이터 복원
    commonValuesCellTexts = currentCommonValuesData;
    
    // 변경이력 초기화
    changeHistory = [];
    saveChangeHistory();
    
    // UI 업데이트
    renderChangeHistoryPanel();
    renderCurriculumTable();
    renderCourses();
    renderMatrix();  // 매트릭스 테이블 즉시 반영
    // 공통가치대응 탭이 활성화된 경우에만 즉시 렌더링
    const commonValuesTab = document.getElementById('commonValues');
    if (commonValuesTab && commonValuesTab.classList.contains('active')) {
        renderCommonValuesTable();
    }
    updateStats();
    
    showToast('모든 변경사항이 초기 상태로 되돌려졌습니다.');
}

// 최근 버전 자동 선택 함수
function selectLatestVersion() {
    if (!versions || Object.keys(versions).length === 0) {
        currentVersion = '기본';
        return;
    }
    
    // 버전 목록에서 최신 버전 찾기
    const versionNames = Object.keys(versions);
    let latestVersion = '기본';
    let latestTimestamp = 0;
    
    versionNames.forEach(versionName => {
        const version = versions[versionName];
        if (version && version.metadata && version.metadata.timestamp) {
            if (version.metadata.timestamp > latestTimestamp) {
                latestTimestamp = version.metadata.timestamp;
                latestVersion = versionName;
            }
        }
    });
    
    // 최신 버전이 '기본'이 아니고 실제로 존재하는 경우에만 선택
    if (latestVersion !== '기본' && versions[latestVersion]) {
        currentVersion = latestVersion;
    } else {
        currentVersion = '기본';
    }
    
    // localStorage 업데이트
}
