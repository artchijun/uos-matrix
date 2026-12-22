/* 공통가치 영역 지도

   읽는 법: 색 영역 하나가 공통가치 하나다. 영역 안에 있는 과목은 모두 그 가치에 속하고,
   속하지 않은 과목은 절대 영역 안에 놓이지 않는다. 겹친 칸은 두 가치에 모두 속한 과목이다.

   과목은 소속 가치의 조합으로 정해진 칸에 들어간다.
         환경만      환경+기술     기술만
         환경+창의   세 가치 모두   기술+창의
                    창의만
   환경은 왼쪽 두 열의 위 두 줄, 기술은 오른쪽 두 열의 위 두 줄, 창의는 아래 두 줄을 차지한다.
   세 영역이 모두 격자 위의 네모라서, 과목 수가 어떻게 달라져도 위 규칙이 깨지지 않는다. */

const VALUE_KEYS = ['value1', 'value2', 'value3'];
const VALUE_NONE = 'none';
const VALUE_STYLE = {
    value1: { name: '환경의 지속가능성', short: '환경', color: '#1976d2' },
    value2: { name: '미래기술의 활용', short: '기술', color: '#d81b60' },
    value3: { name: '창의적 문제해결', short: '창의', color: '#388e3c' }
};
// 소속 조합 → 칸 이름. 자리는 style.css의 .map-cell-*
const MAP_CELLS = [['value1'], ['value1', 'value2'], ['value2'], ['value1', 'value3'], ['value1', 'value2', 'value3'], ['value2', 'value3'], ['value3']];

const SUBJECT_BORDER = {
    '설계': '#8d8d8d', '디지털': '#a1887f', '역사': '#d84315', '이론': '#00897b', '도시': '#c2185b',
    '사회': '#5e35b1', '기술': '#ef6c00', '실무': '#43a047', '비교과': '#7c9a54'
};
const CATEGORY_BORDER = {
    '교양': '#6c757d', '건축적사고': '#1976d2', '설계': '#c62828', '기술': '#f57c00', '실무': '#388e3c', '기타': '#7b1fa2'
};

const isTouchLayout = () => window.matchMedia('(max-width: 768px), (pointer: coarse)').matches;

// 네 보기가 함께 쓰는 선택 상태. node: 고른 과목 id, value: 고른 가치, hoverValue: 가리킨 가치
const graphState = { node: null, value: null, hoverValue: null, sameTerm: true, sameField: true };

function getItemColor(item) {
    const { subjectTypeColors, categoryColors } = generateColorLegend();
    return colorModeBySubjectType
        ? { fill: subjectTypeColors[item.field] || '#f5f5f5', line: SUBJECT_BORDER[item.field] || '#757575' }
        : { fill: categoryColors[item.course.category] || '#f8f9fa', line: CATEGORY_BORDER[item.course.category] || '#6c757d' };
}

// 고른 과목과 이어지는 이유 (같은 학기, 같은 분야)
function getRelation(item, chosen) {
    if (!chosen || item === chosen) return [];
    return [
        graphState.sameTerm && item.term && item.term === chosen.term && '같은 학기',
        graphState.sameField && item.field === chosen.field && '같은 분야'
    ].filter(Boolean);
}

function drawValueMap(items) {
    const chosen = items.find(i => i.course.id === graphState.node);
    const group = values => items.filter(i => i.values.length === values.length && values.every(v => i.values.includes(v)))
        .sort((a, b) => fieldRank(a.field) - fieldRank(b.field) || a.term.localeCompare(b.term) || a.course.courseName.localeCompare(b.course.courseName, 'ko'));
    const chip = item => {
        const color = getItemColor(item);
        const relation = getRelation(item, chosen);
        const state = chosen ? (item === chosen ? ' chosen' : relation.length ? ' related' : ' dim') : '';
        return `<button type="button" class="map-course${state}" data-course="${escapeHtml(item.course.id)}" data-focus="m|${escapeHtml(item.course.id)}" aria-pressed="${item === chosen}" style="--fill:${color.fill};--line:${color.line}">
            <b>${escapeHtml(item.course.courseName)}</b>${valueView.detail ? `<small>${escapeHtml(describeItem(item))}</small>` : ''}${relation.length ? `<em>${relation.join(' · ')}</em>` : ''}</button>`;
    };
    const cell = (values, title) => {
        const list = values.length ? group(values) : items.filter(i => !i.values.length);
        return `<div class="map-cell map-cell-${values.map(v => v.slice(-1)).join('') || 'none'}" data-values="${values.join(' ')}">
            <p>${title} <span>${list.length ? `${list.length}과목${sumCredits(list) ? ` · ${sumCredits(list)}학점` : ''}` : '없음'}</span></p>
            <div class="map-courses">${list.map(chip).join('')}</div></div>`;
    };
    const cellTitle = values => values.length === 3 ? '세 가치 모두' : values.length === 1 ? `${VALUE_STYLE[values[0]].short}만` : values.map(v => VALUE_STYLE[v].short).join(' + ');
    const region = key => {
        const list = items.filter(i => i.values.includes(key));
        return `<div class="map-region map-region-${key.slice(-1)}" style="--value:${VALUE_STYLE[key].color}" data-region="${key}"></div>
            <button type="button" class="map-title map-title-${key.slice(-1)}" style="--value:${VALUE_STYLE[key].color}" data-region-title="${key}" data-focus="r|${key}" aria-pressed="${graphState.value === key}"><b>${VALUE_STYLE[key].name}</b> <span>${list.length}과목 · ${sumCredits(list)}학점</span></button>`;
    };
    const none = items.filter(i => !i.values.length);
    const assigned = items.length - none.length;
    const multi = items.filter(i => i.values.length > 1).length;
    return `${assigned ? '' : `<div class="value-empty"><strong>아직 공통가치에 배정된 과목이 없습니다.</strong><br>${isTouchLayout() ? '컴퓨터에서 배정하면 과목이 영역 안으로 들어갑니다.' : '「눌러서 배정」에서 과목마다 가치를 고르면 영역 안으로 들어갑니다.'}</div>`}
        <div class="map-options"><span>고른 과목과 함께 밝히기</span>
            <label><input type="checkbox" data-option="sameTerm" ${graphState.sameTerm ? 'checked' : ''}> 같은 학기</label>
            <label><input type="checkbox" data-option="sameField" ${graphState.sameField ? 'checked' : ''}> 같은 분야</label></div>
        <div class="value-map">${VALUE_KEYS.map(region).join('')}${MAP_CELLS.map(v => cell(v, cellTitle(v))).join('')}</div>
        ${none.length ? cell([], '배정 안 됨') : ''}
        ${valueDetail(items, `배정된 과목 ${assigned}개, 두 가치 이상에 속한 과목 ${multi}개. 과목이나 가치 이름을 눌러 보세요.`)}`;
}

// 가치를 고르거나 가리키면 그 가치에 속하지 않은 칸을 흐리게 하고, 아래 표의 제목 칸과 맞춘다
function applyGraphState() {
    const active = graphState.hoverValue || graphState.value;
    document.querySelectorAll('.map-cell').forEach(cell => {
        cell.classList.toggle('dim', !!active && !cell.dataset.values.split(' ').includes(active));
    });
    document.querySelectorAll('[data-region]').forEach(r => r.classList.toggle('active', r.dataset.region === active));
    document.querySelectorAll('[data-region-title]').forEach(b => b.setAttribute('aria-pressed', b.dataset.regionTitle === graphState.value));
    document.querySelectorAll('#commonValuesTable thead th[data-value-key]').forEach(th => {
        th.classList.toggle('selected', graphState.value === th.dataset.valueKey);
    });
    VALUE_KEYS.forEach(key => document.querySelectorAll(`#commonValuesTable .col-${key}`).forEach(td => {
        td.classList.toggle('selected-group', graphState.value === key);
    }));
}

function selectValue(key) {
    graphState.value = graphState.value === key ? null : key;
    graphState.hoverValue = null;
    applyGraphState();
}

// 표의 가치 제목: 가리키면 지도에서 밝히고, 누르면 고정한다
document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('#commonValuesTable thead th[data-value-key]').forEach(th => {
        const key = th.dataset.valueKey;
        th.style.cursor = 'pointer';
        th.addEventListener('mouseenter', () => { graphState.hoverValue = key; applyGraphState(); });
        th.addEventListener('mouseleave', () => { graphState.hoverValue = null; applyGraphState(); });
        th.addEventListener('click', () => selectValue(key));
    });
});
