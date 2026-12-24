/* 한 화면 맞춤에서 작은 글자를 읽기 쉽게: 표에 마우스를 올리면 그 줄과 칸을 옅게 칠하고, 내용을 큰 글자로 보여 준다.
   표는 건드리지 않는다. 화면 위에 띠 두 개와 쪽지 하나를 겹치며, 누르기와 끌기를 막지 않는다. */
const LENS_BELOW = 11; // 이보다 작은 글자일 때만 쪽지를 띄운다

const LENS_TABLES = {
    matrixTable: cell => {
        const id = cell.parentElement.dataset.courseId, course = courses.find(c => c.id === id) || deletedCoursesData[id];
        const k = cell.dataset.colIndex, name = k === undefined ? '' : document.querySelectorAll('#matrixTable thead tr:nth-child(4) th')[k]?.textContent.trim();
        if (!course || cell.classList.contains('no-edit')) return null; // 과목명에는 원래 설명 쪽지가 있다
        return { title: course.courseName, side: `${course.yearSemester} · ${course.isRequired} · ${course.credits}학점`, text: name && `${+k + 1}. ${name}`, mark: cell.textContent.trim(), column: !!name };
    },
    coursesTable: cell => {
        const text = n => cell.parentElement.cells[n]?.textContent.trim().replace(/^-$/, '') || '';
        if (cell.querySelector('button')) return null;
        return { title: text(2), side: [text(0), text(7), text(4) && `${text(4)}학점`, text(3)].filter(Boolean).join(' · '), text: text(8) };
    }
};

(() => {
    const part = name => document.body.appendChild(Object.assign(document.createElement('div'), { className: `lens-${name}`, hidden: true }));
    const place = (el, r) => { el.hidden = false; Object.assign(el.style, { left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` }); };
    let row, column, note, now = null;
    const hide = () => { now = null; if (row) row.hidden = column.hidden = note.hidden = true; };

    function show(cell, event) {
        const table = cell.closest('table'), info = LENS_TABLES[table.id](cell);
        if (!row) { row = part('row'); column = part('column'); note = part('note'); }
        const c = cell.getBoundingClientRect(), t = table.getBoundingClientRect(), first = [...cell.parentElement.cells].find(x => x.offsetWidth && x.rowSpan === 1).getBoundingClientRect();
        place(row, { left: first.left, top: c.top, width: t.right - first.left, height: c.height });
        if (info?.column) place(column, { left: c.left, top: t.top, width: c.width, height: t.height }); else column.hidden = true;
        note.hidden = !info || (fitManual[topTab()] || fitLast[topTab()]?.font || 12) >= LENS_BELOW;
        if (note.hidden) return;
        note.replaceChildren(...[['b', info.title], ['small', info.side], info.text && ['span', info.text], info.mark && ['i', info.mark]].filter(Boolean).map(([tag, text]) => Object.assign(document.createElement(tag), { textContent: text })));
        move(event);
    }
    function move(event) {
        if (!note || note.hidden) return;
        const w = note.offsetWidth, h = note.offsetHeight, r = row.getBoundingClientRect();
        note.style.left = `${Math.max(8, Math.min(event.clientX + 18, innerWidth - w - 8))}px`;
        note.style.top = `${r.bottom + 12 + h > innerHeight - 8 ? r.top - h - 12 : r.bottom + 12}px`;
    }

    document.addEventListener('mousemove', event => {
        const cell = isFitActive() && !event.buttons && event.target.closest?.('#matrixTable tbody td, #coursesTable tbody td');
        if (!cell || cell.rowSpan > 1 || cell.isContentEditable || document.activeElement?.isContentEditable) return hide();
        if (cell !== now) { now = cell; show(cell, event); } else move(event);
    });
    ['mousedown', 'scroll', 'keydown', 'resize', 'blur'].forEach(type => window.addEventListener(type, hide, true));
    document.documentElement.addEventListener('mouseleave', hide);
})();
