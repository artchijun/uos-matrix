/* 색상 범례에서 과목 골라 보기 (이수모형, 공통가치대응, 새 보기)
   범례 항목을 가리키면 그 분야의 과목만 또렷하게 남긴다. 누르면 고정되고, 다시 누르거나 Esc를 누르면 풀린다.
   블록에 표시를 달지 않고 스타일 규칙 하나로 흐리게 하므로, 표를 다시 그려도 그대로 유지된다. */

const LEGEND_TABS = { curriculum: 'colorLegendCurriculum', commonValues: 'colorLegendCommonValues', drafts: 'colorLegendDrafts' };
const legendFocus = { curriculum: {}, commonValues: {}, drafts: {} }; // { pin, hover }: 범례 항목 이름
const legendStyle = document.head.appendChild(document.createElement('style'));

function applyLegendFocus() {
    legendStyle.textContent = Object.entries(LEGEND_TABS).map(([tab, id]) => {
        const items = [...document.querySelectorAll(`#${id} .color-legend-item`)], focus = legendFocus[tab];
        const byField = tab === 'drafts' || (tab === 'curriculum' ? colorModeBySubjectTypeCurriculum : colorModeBySubjectType);
        const match = key => `[data-${byField ? 'field' : 'category'}="${CSS.escape(key)}"]`;
        if (!items.some(i => i.dataset.key === focus.pin)) focus.pin = null; // 색상 기준을 바꾸면 항목이 달라진다
        const key = focus.hover || focus.pin;
        items.forEach(i => {
            i.setAttribute('aria-pressed', i.dataset.key === focus.pin);
            i.classList.toggle('dim', !!key && i.dataset.key !== key);
            i.title = document.querySelector(`#${tab} :is(.course-block, .draft-item)${match(i.dataset.key)}`) ? '' : '해당하는 과목이 없습니다';
        });
        if (!key) return '';
        const root = `#${tab}:has(:is(.course-block, .draft-item)${match(key)})`; // 해당 과목이 하나도 없으면 흐리게 하지 않는다
        return `${root} :is(.course-block, .bubble, .draft-item):not(${match(key)}) { opacity: .16 !important; }
            ${root} :is(.course-block, .bubble, .draft-item)${match(key)} { opacity: 1 !important; }
            ${root} :is(#moveArrowsCanvas, #moveArrowsHoverCanvas, .bubble-links) { opacity: .15; }`;
    }).join('\n');
}

function setLegendFocus(tab, change) {
    Object.assign(legendFocus[tab], change);
    applyLegendFocus();
}

window.addEventListener('DOMContentLoaded', () => Object.entries(LEGEND_TABS).forEach(([tab, id]) => {
    const legend = document.getElementById(id), keyOf = e => e.target.closest('.color-legend-item')?.dataset.key;
    if (!legend) return;
    const togglePin = key => { if (key) setLegendFocus(tab, { pin: legendFocus[tab].pin === key ? null : key, hover: null }); };
    legend.addEventListener('pointerover', e => { if (e.pointerType === 'mouse' && keyOf(e)) setLegendFocus(tab, { hover: keyOf(e) }); });
    legend.addEventListener('pointerleave', () => setLegendFocus(tab, { hover: null }));
    legend.addEventListener('click', e => togglePin(keyOf(e)));
    legend.addEventListener('keydown', e => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); togglePin(keyOf(e)); }
        if (e.key === 'Escape') setLegendFocus(tab, { pin: null, hover: null });
    });
}));
