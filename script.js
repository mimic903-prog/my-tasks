// ============================================================
// 상수 정의
// ============================================================

const STORAGE_KEY = 'tasks';       // 할 일 목록을 저장하는 localStorage 키
const FILTER_KEY = 'taskFilter';   // 마지막으로 선택한 카테고리 필터
const SORT_KEY = 'taskSort';       // 마지막으로 선택한 정렬 방식
const THEME_KEY = 'theme';         // 다크/라이트 테마

// 카테고리 값(work/personal/study) -> 화면에 보여줄 한글 이름
const CATEGORY_LABELS = {
  work: '업무',
  personal: '개인',
  study: '공부'
};

// 카테고리순 정렬에서 사용할 고정 순서
const CATEGORY_ORDER = ['work', 'personal', 'study'];

// Alt+1~4 단축키가 각각 어떤 필터로 연결되는지 (filter-btn의 순서와 동일)
const FILTER_ORDER = ['all', 'work', 'personal', 'study'];

// 대시보드 상단에 표시할 오늘의 격언 (매 새로고침마다 하나를 무작위로 고릅니다)
const QUOTES = [
  '작은 진전도 진전입니다.',
  '오늘 할 일을 내일로 미루지 마세요.',
  '시작이 반이다.',
  '천 리 길도 한 걸음부터.',
  '완벽보다 완료가 낫다.',
  '하나씩 해내다 보면 어느새 끝나 있습니다.',
  '가장 좋은 때는 바로 지금입니다.'
];

// ============================================================
// DOM 요소 참조
// ============================================================

const taskInput = document.getElementById('task-input');
const categorySelect = document.getElementById('category-select');
const addBtn = document.getElementById('add-btn');
const taskList = document.getElementById('task-list');
const filterBtns = document.querySelectorAll('.filter-btn');
const searchInput = document.getElementById('search-input');
const sortSelect = document.getElementById('sort-select');
const clearCompletedBtn = document.getElementById('clear-completed-btn');
const exportBtn = document.getElementById('export-btn');
const importBtn = document.getElementById('import-btn');
const importFileInput = document.getElementById('import-file-input');
const themeToggleInput = document.getElementById('theme-toggle-input');
const toast = document.getElementById('toast');
const quoteText = document.getElementById('quote-text');

const progressText = document.getElementById('progress-text');
const todayText = document.getElementById('today-text');
const progressTrack = document.getElementById('progress-track');
const progressFill = document.getElementById('progress-fill');
const encouragementText = document.getElementById('encouragement-text');
const categoryStats = document.getElementById('category-stats');
const remainingBadge = document.getElementById('remaining-badge');

// ============================================================
// 애플리케이션 상태
// ============================================================

let tasks = loadTasks();               // 할 일 배열. 이 배열의 순서가 곧 "수동 정렬" 순서입니다.
let currentFilter = loadFilter();      // 'all' | 'work' | 'personal' | 'study'
let currentSort = loadSortMode();      // 'completed' | 'created' | 'category' | 'manual'
let searchQuery = '';                  // 검색창에 입력된 값 (디바운스 적용됨)
let editingId = null;                  // 현재 인라인 수정 중인 할 일의 id
let justAddedId = null;                // 방금 추가되어 페이드인 애니메이션을 줄 항목의 id
let justToggledId = null;              // 방금 완료 토글되어 슬라이드 애니메이션을 줄 항목의 id
let draggedId = null;                  // 드래그 중인 항목의 id (수동 정렬용)
let lastDeleted = null;                // 실행 취소(undo)를 위한 마지막 삭제 항목: { task, index }
let toastTimeout = null;               // 토스트 자동 숨김 타이머

// ============================================================
// 유틸리티: 디바운스
// ============================================================

// fn을 delay(ms) 동안 추가 호출이 없을 때까지 미뤘다가 마지막 호출만 실행합니다.
// 검색창 입력이나 localStorage 저장처럼 "짧은 시간에 여러 번 발생할 수 있는" 작업에 사용합니다.
function debounce(fn, delay) {
  let timerId = null;
  return function debounced(...args) {
    clearTimeout(timerId);
    timerId = setTimeout(() => fn.apply(this, args), delay);
  };
}

// ============================================================
// 데이터 저장/불러오기 (localStorage)
// ============================================================

function loadTasks() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    // 예전 버전 데이터(카테고리 필드가 없는 경우)를 위한 기본값 보정
    return parsed.map(task => ({ category: 'work', ...task }));
  } catch (err) {
    // localStorage에 손상된 값이 들어있는 경우를 대비한 방어 코드
    console.error('할 일 목록을 불러오지 못했습니다:', err);
    return [];
  }
}

// 실제로 localStorage에 쓰는 함수. 저장 공간 초과 등 예외 상황을 처리합니다.
function persistTasks() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks));
  } catch (err) {
    console.error('할 일 목록 저장에 실패했습니다:', err);
    showToast('저장에 실패했습니다. 저장 공간을 확인해주세요.');
  }
}

// 화면 갱신은 즉시 하되, 실제 디스크(localStorage) 쓰기는 250ms debounce로 묶어서
// 짧은 시간에 여러 번 변경이 일어나도 저장은 한 번만 수행되도록 합니다.
const debouncedSaveTasks = debounce(persistTasks, 250);

// 사용자가 저장이 완료되기 전에 탭을 닫는 경우를 대비해, 탭이 닫히기 직전에
// 남아있는 변경사항을 즉시(디바운스 없이) 저장합니다.
window.addEventListener('beforeunload', persistTasks);

function loadFilter() {
  return localStorage.getItem(FILTER_KEY) || 'all';
}

function saveFilter() {
  localStorage.setItem(FILTER_KEY, currentFilter);
}

function loadSortMode() {
  return localStorage.getItem(SORT_KEY) || 'completed';
}

function saveSortMode() {
  localStorage.setItem(SORT_KEY, currentSort);
}

// ============================================================
// 토스트 알림 (모든 인터랙션에 대한 시각적/스크린리더 피드백)
// ============================================================

// message만 전달하면 단순 알림, actionLabel/actionFn까지 전달하면
// "실행 취소" 같은 버튼이 있는 토스트를 보여줍니다.
// toast 요소에는 aria-live="polite"가 걸려있어 스크린 리더도 내용을 읽어줍니다.
function showToast(message, actionLabel, actionFn) {
  toast.innerHTML = '';

  const text = document.createElement('span');
  text.textContent = message;
  toast.appendChild(text);

  if (actionLabel && actionFn) {
    const actionBtn = document.createElement('button');
    actionBtn.className = 'toast-action';
    actionBtn.textContent = actionLabel;
    actionBtn.addEventListener('click', () => {
      actionFn();
      toast.classList.remove('show');
    });
    toast.appendChild(actionBtn);
  }

  toast.classList.add('show');
  clearTimeout(toastTimeout);
  // 실행취소처럼 버튼이 있는 토스트는 조금 더 오래 보여줍니다.
  toastTimeout = setTimeout(() => toast.classList.remove('show'), actionLabel ? 4000 : 1800);
}

// ============================================================
// 다크 모드
// ============================================================

function loadTheme() {
  return localStorage.getItem(THEME_KEY) || 'light';
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(THEME_KEY, theme);
  themeToggleInput.checked = theme === 'dark';
}

function toggleTheme() {
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  applyTheme(next);
  showToast(next === 'dark' ? '다크 모드로 전환되었습니다' : '라이트 모드로 전환되었습니다');
}

// ============================================================
// 할 일 CRUD
// ============================================================

function addTask(text, category) {
  const trimmed = text.trim();
  if (!trimmed) return;

  // 중복 할 일 확인: 대소문자 구분 없이 같은 문구가 이미 있으면 한 번 더 확인합니다.
  const isDuplicate = tasks.some(
    task => task.text.trim().toLowerCase() === trimmed.toLowerCase()
  );
  if (isDuplicate) {
    const proceed = confirm('이미 같은 내용의 할 일이 있습니다. 그래도 추가할까요?');
    if (!proceed) return;
  }

  const newTask = {
    id: Date.now(),
    text: trimmed,
    completed: false,
    createdAt: new Date().toISOString(),
    category
  };

  tasks.push(newTask);
  justAddedId = newTask.id;
  debouncedSaveTasks();
  render();
  showToast('할 일을 추가했습니다');
}

function deleteTask(id) {
  const li = taskList.querySelector(`.task-item[data-id="${id}"]`);

  // 배열에서 실제로 제거하고, 실행 취소를 위해 원래 위치를 기억해둔 뒤 저장/렌더링합니다.
  const finish = () => {
    const index = tasks.findIndex(task => task.id === id);
    if (index === -1) return;

    lastDeleted = { task: tasks[index], index };
    tasks.splice(index, 1);
    debouncedSaveTasks();
    render();
    showToast('할 일을 삭제했습니다', '실행 취소', undoDelete);
    taskInput.focus(); // 삭제 후 포커스를 입력창으로 되돌려 계속 입력할 수 있게 합니다.
  };

  if (!li) {
    // 화면에 없는 항목(이미 필터링됨 등)이면 애니메이션 없이 바로 처리
    finish();
    return;
  }

  // 페이드아웃 애니메이션이 끝난 뒤에 실제 데이터를 제거합니다.
  li.classList.add('task-removing');
  li.addEventListener('animationend', finish, { once: true });
}

function undoDelete() {
  if (!lastDeleted) return;

  const insertAt = Math.min(lastDeleted.index, tasks.length);
  tasks.splice(insertAt, 0, lastDeleted.task);
  lastDeleted = null;

  debouncedSaveTasks();
  render();
  showToast('삭제를 취소했습니다');
}

function toggleTask(id) {
  const task = tasks.find(task => task.id === id);
  if (!task) return;

  task.completed = !task.completed;
  debouncedSaveTasks();
  justToggledId = id;
  render();
}

function clearCompleted() {
  const completedCount = tasks.filter(task => task.completed).length;
  if (completedCount === 0) return;

  const confirmed = confirm(`완료된 항목 ${completedCount}개를 삭제할까요?`);
  if (!confirmed) return;

  tasks = tasks.filter(task => !task.completed);
  debouncedSaveTasks();
  render();
  showToast(`완료 항목 ${completedCount}개를 삭제했습니다`);
}

// 더블클릭으로 인라인 수정 모드 진입
function startEdit(id) {
  editingId = id;
  render();
}

function saveEdit(id, text, category) {
  const task = tasks.find(task => task.id === id);
  const trimmed = text.trim();

  if (task && trimmed) {
    task.text = trimmed;
    task.category = category;
    debouncedSaveTasks();
  }

  editingId = null;
  render();
  restoreFocusAfterEdit(id);
}

function cancelEdit() {
  const id = editingId;
  editingId = null;
  render();
  restoreFocusAfterEdit(id);
}

// 수정 모드가 끝난 뒤 포커스를 잃어버리지 않도록, 해당 항목의 체크박스로 되돌려줍니다.
// (필터/검색 때문에 항목이 화면에서 사라진 경우에는 입력창으로 대신 이동)
function restoreFocusAfterEdit(id) {
  const li = taskList.querySelector(`.task-item[data-id="${id}"]`);
  const checkbox = li && li.querySelector('input[type="checkbox"]');
  if (checkbox) {
    checkbox.focus();
  } else {
    taskInput.focus();
  }
}

// 드래그 앤 드롭으로 수동 정렬: draggedId 항목을 targetId 항목의 자리로 옮깁니다.
// tasks 배열 자체의 순서를 바꾸는 것이므로, 이 순서가 그대로 저장되고
// '수동 정렬' 모드에서 그대로 사용됩니다.
function moveTask(draggedId, targetId) {
  const fromIndex = tasks.findIndex(task => task.id === draggedId);
  const toIndex = tasks.findIndex(task => task.id === targetId);
  if (fromIndex === -1 || toIndex === -1 || fromIndex === toIndex) return;

  const [movedTask] = tasks.splice(fromIndex, 1);
  tasks.splice(toIndex, 0, movedTask);

  debouncedSaveTasks();
  render();
}

// ============================================================
// 필터 / 정렬
// ============================================================

function setFilter(filter) {
  currentFilter = filter;
  saveFilter();
  render();
}

function setSortMode(mode) {
  currentSort = mode;
  saveSortMode();
  render();
}

function compareByCreatedAt(a, b) {
  return new Date(a.createdAt) - new Date(b.createdAt);
}

// 현재 정렬 모드에 맞게 목록을 정렬해서 반환합니다. (원본 배열은 건드리지 않음)
function sortTasksForDisplay(list) {
  const copy = [...list];

  if (currentSort === 'manual') {
    // tasks 배열 자체의 순서(드래그로 정한 순서)를 그대로 사용합니다.
    return copy;
  }

  if (currentSort === 'created') {
    return copy.sort(compareByCreatedAt);
  }

  if (currentSort === 'category') {
    return copy.sort((a, b) => {
      const diff = CATEGORY_ORDER.indexOf(a.category) - CATEGORY_ORDER.indexOf(b.category);
      return diff !== 0 ? diff : compareByCreatedAt(a, b);
    });
  }

  // 기본값 'completed': 미완료 항목이 위, 완료 항목이 아래로 정렬됩니다.
  return copy.sort((a, b) => {
    const diff = Number(a.completed) - Number(b.completed);
    return diff !== 0 ? diff : compareByCreatedAt(a, b);
  });
}

// ============================================================
// 데이터 내보내기 / 가져오기
// ============================================================

function exportTasks() {
  try {
    const dataStr = JSON.stringify(tasks, null, 2);
    const blob = new Blob([dataStr], { type: 'application/json' });
    const url = URL.createObjectURL(blob);

    // 보이지 않는 <a download> 링크를 만들어 클릭한 뒤 바로 제거하는, 흔히 쓰이는 다운로드 트릭입니다.
    const link = document.createElement('a');
    link.href = url;
    link.download = `my-tasks-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);

    showToast('할 일 목록을 내보냈습니다');
  } catch (err) {
    console.error('내보내기에 실패했습니다:', err);
    showToast('내보내기에 실패했습니다');
  }
}

// 가져온 JSON이 신뢰할 수 있는 형태인지 검사하고, 부족한 필드는 기본값으로 채웁니다.
// 형식이 잘못되었으면 에러를 던져서 호출한 쪽에서 사용자에게 안내하게 합니다.
function validateImportedTasks(data) {
  if (!Array.isArray(data)) {
    throw new Error('파일 형식이 올바르지 않습니다. (목록 배열이 아닙니다)');
  }

  return data.map((item, index) => {
    if (!item || typeof item !== 'object' || typeof item.text !== 'string' || !item.text.trim()) {
      throw new Error(`${index + 1}번째 항목의 형식이 올바르지 않습니다.`);
    }

    const createdAtValid = typeof item.createdAt === 'string' && !Number.isNaN(Date.parse(item.createdAt));

    return {
      id: typeof item.id === 'number' ? item.id : Date.now() + index,
      text: item.text.trim(),
      completed: Boolean(item.completed),
      createdAt: createdAtValid ? item.createdAt : new Date().toISOString(),
      category: CATEGORY_LABELS[item.category] ? item.category : 'work'
    };
  });
}

function handleImportFile(file) {
  const reader = new FileReader();

  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      const imported = validateImportedTasks(data);

      const confirmed = confirm(
        `${imported.length}개 항목을 가져오면 현재 목록(${tasks.length}개)을 대체합니다. 계속할까요?`
      );
      if (!confirmed) return;

      tasks = imported;
      lastDeleted = null;
      persistTasks(); // 데이터를 통째로 교체하는 작업이므로 디바운스 없이 바로 저장합니다.
      render();
      showToast(`${imported.length}개 항목을 가져왔습니다`);
    } catch (err) {
      console.error('가져오기에 실패했습니다:', err);
      alert(`가져오기에 실패했습니다: ${err.message}`);
    }
  };

  reader.onerror = () => {
    alert('파일을 읽는 중 오류가 발생했습니다.');
  };

  reader.readAsText(file);
}

// ============================================================
// 시간 표시 / 대시보드
// ============================================================

function formatRelativeTime(isoString) {
  const diffSec = Math.floor((Date.now() - new Date(isoString).getTime()) / 1000);

  if (diffSec < 60) return '방금 전';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}분 전`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `${diffHour}시간 전`;
  const diffDay = Math.floor(diffHour / 24);
  return `${diffDay}일 전`;
}

// 완료율에 따라 다른 응원 메시지를 보여줍니다.
function getEncouragement(percent, total) {
  if (total === 0) return '오늘의 할 일을 추가해보세요.';
  if (percent === 100) return '모든 할 일을 완료했습니다. 정말 잘하셨어요!';
  if (percent >= 70) return '거의 다 왔어요. 조금만 더 힘내세요!';
  if (percent >= 40) return '순조롭게 진행 중입니다.';
  return '시작이 좋습니다. 하나씩 해나가 봐요.';
}

function updateDashboard() {
  const total = tasks.length;
  const completed = tasks.filter(task => task.completed).length;
  const percent = total === 0 ? 0 : Math.round((completed / total) * 100);

  progressText.textContent = `${completed}/${total} 완료 (${percent}%)`;
  progressFill.style.width = `${percent}%`;
  // 스크린 리더 사용자를 위해 진행률 바의 ARIA 값도 함께 갱신합니다.
  progressTrack.setAttribute('aria-valuenow', String(percent));
  progressTrack.setAttribute('aria-valuetext', `${completed}/${total} 완료, ${percent}%`);

  const todayStr = new Date().toDateString();
  const todayCount = tasks.filter(task => new Date(task.createdAt).toDateString() === todayStr).length;
  todayText.textContent = `오늘 추가 ${todayCount}개`;

  remainingBadge.textContent = total - completed;
  clearCompletedBtn.disabled = completed === 0;
  encouragementText.textContent = getEncouragement(percent, total);

  categoryStats.innerHTML = '';
  Object.keys(CATEGORY_LABELS).forEach(category => {
    const catTasks = tasks.filter(task => task.category === category);
    const catCompleted = catTasks.filter(task => task.completed).length;

    const stat = document.createElement('div');
    stat.className = `category-stat category-${category}`;
    stat.textContent = `${CATEGORY_LABELS[category]} ${catCompleted}/${catTasks.length}`;
    categoryStats.appendChild(stat);
  });
}

// ============================================================
// 목록 항목 렌더링
// ============================================================

// 일반 상태(보기 모드)의 <li> 내부를 채웁니다.
// 개별 요소에 이벤트 리스너를 직접 달지 않고, 클릭/변경 이벤트는 taskList에서
// "이벤트 위임(delegation)"으로 한 번에 처리합니다 (항목이 많아져도 리스너 개수가 늘지 않음).
function buildViewRow(li, task) {
  if (currentSort === 'manual') {
    const handle = document.createElement('span');
    handle.className = 'drag-handle';
    handle.textContent = '⋮⋮';
    handle.setAttribute('aria-hidden', 'true');
    li.appendChild(handle);
  }

  const checkbox = document.createElement('input');
  checkbox.type = 'checkbox';
  checkbox.checked = task.completed;
  checkbox.setAttribute('aria-label', `${task.text} 완료 처리`);
  li.appendChild(checkbox);

  const span = document.createElement('span');
  span.className = 'task-text';
  span.textContent = task.text;
  span.title = '더블클릭하여 수정';
  li.appendChild(span);

  const categoryTag = document.createElement('span');
  categoryTag.className = `category-tag category-${task.category}`;
  categoryTag.textContent = CATEGORY_LABELS[task.category];
  li.appendChild(categoryTag);

  const time = document.createElement('span');
  time.className = 'task-time';
  time.textContent = formatRelativeTime(task.createdAt);
  li.appendChild(time);

  const deleteBtn = document.createElement('button');
  deleteBtn.className = 'delete-btn';
  deleteBtn.textContent = '×';
  deleteBtn.setAttribute('aria-label', `${task.text} 삭제`);
  li.appendChild(deleteBtn);
}

// 수정 상태(편집 모드)의 <li> 내부를 채웁니다.
// 이 항목은 한 번에 하나만 존재하므로, 위임 대신 직접 이벤트를 답니다.
function buildEditRow(li, task) {
  const editInput = document.createElement('input');
  editInput.type = 'text';
  editInput.className = 'edit-input';
  editInput.value = task.text;
  editInput.setAttribute('aria-label', '할 일 내용 수정');

  const editCategory = document.createElement('select');
  editCategory.className = 'edit-category-select';
  editCategory.setAttribute('aria-label', '카테고리 수정');
  Object.entries(CATEGORY_LABELS).forEach(([value, label]) => {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    if (value === task.category) option.selected = true;
    editCategory.appendChild(option);
  });

  const commit = () => saveEdit(task.id, editInput.value, editCategory.value);

  editInput.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') commit();
    if (e.key === 'Escape') cancelEdit();
  });

  editCategory.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') cancelEdit();
  });

  // editInput <-> editCategory 사이를 이동할 때는 저장하지 않고,
  // 이 <li> 바깥으로 포커스가 완전히 벗어날 때만 자동 저장합니다.
  // (그냥 input의 blur 이벤트만 쓰면 카테고리 select를 클릭하는 순간 먼저 저장되어버려
  //  카테고리를 바꿀 수 없게 되는 문제가 있어 li 단위로 처리합니다)
  li.addEventListener('focusout', (e) => {
    if (!li.contains(e.relatedTarget)) {
      commit();
    }
  });

  li.appendChild(editInput);
  li.appendChild(editCategory);
}

function render() {
  updateDashboard();

  filterBtns.forEach(btn => {
    const isActive = btn.dataset.filter === currentFilter;
    btn.classList.toggle('active', isActive);
    btn.setAttribute('aria-pressed', String(isActive));
  });

  taskList.innerHTML = '';

  const query = searchQuery.trim().toLowerCase();
  const filtered = tasks.filter(task => {
    const matchesFilter = currentFilter === 'all' || task.category === currentFilter;
    const matchesSearch = task.text.toLowerCase().includes(query);
    return matchesFilter && matchesSearch;
  });
  const sorted = sortTasksForDisplay(filtered);

  if (sorted.length === 0) {
    const empty = document.createElement('li');
    empty.className = 'empty-message';
    empty.textContent = tasks.length === 0
      ? '할 일이 없습니다. 추가해보세요!'
      : '조건에 맞는 할 일이 없습니다.';
    taskList.appendChild(empty);
    justAddedId = null;
    justToggledId = null;
    return;
  }

  // 여러 개의 <li>를 DOM에 하나씩 appendChild 하면 그때마다 리플로우가 발생할 수 있습니다.
  // 메모리 상의 DocumentFragment에 모아두었다가 마지막에 한 번만 taskList에 붙이면
  // 항목이 100개 이상이어도 리플로우가 1번으로 줄어들어 훨씬 부드럽습니다.
  const fragment = document.createDocumentFragment();

  sorted.forEach(task => {
    const li = document.createElement('li');
    let className = 'task-item' + (task.completed ? ' completed' : '');
    if (task.id === justAddedId) className += ' task-enter';
    if (task.id === justToggledId) className += ' task-toggle';
    li.className = className;
    li.dataset.id = task.id;
    li.draggable = currentSort === 'manual';

    if (task.id === editingId) {
      buildEditRow(li, task);
    } else {
      buildViewRow(li, task);
    }

    fragment.appendChild(li);
  });

  taskList.appendChild(fragment);

  justAddedId = null;
  justToggledId = null;

  if (editingId !== null) {
    const input = taskList.querySelector('.edit-input');
    if (input) {
      input.focus();
      input.select();
    }
  }
}

// ============================================================
// 이벤트 위임: taskList 하나에만 리스너를 달아 모든 항목의
// 체크/삭제/더블클릭/드래그를 처리합니다.
// ============================================================

taskList.addEventListener('click', (e) => {
  const deleteBtn = e.target.closest('.delete-btn');
  if (!deleteBtn) return;
  const li = deleteBtn.closest('.task-item');
  if (li) deleteTask(Number(li.dataset.id));
});

taskList.addEventListener('change', (e) => {
  if (!e.target.matches('input[type="checkbox"]')) return;
  const li = e.target.closest('.task-item');
  if (li) toggleTask(Number(li.dataset.id));
});

taskList.addEventListener('dblclick', (e) => {
  if (!e.target.classList.contains('task-text')) return;
  const li = e.target.closest('.task-item');
  if (li) startEdit(Number(li.dataset.id));
});

// --- 드래그 앤 드롭 수동 정렬 (currentSort === 'manual'일 때만 동작) ---

taskList.addEventListener('dragstart', (e) => {
  const li = e.target.closest('.task-item');
  if (!li || currentSort !== 'manual') return;
  draggedId = Number(li.dataset.id);
  li.classList.add('dragging');
});

taskList.addEventListener('dragend', (e) => {
  const li = e.target.closest('.task-item');
  if (li) li.classList.remove('dragging');
  draggedId = null;
});

taskList.addEventListener('dragover', (e) => {
  const li = e.target.closest('.task-item');
  if (!li || currentSort !== 'manual') return;
  e.preventDefault(); // 드롭을 허용하려면 dragover의 기본 동작을 반드시 막아야 합니다.
  li.classList.add('drag-over');
});

taskList.addEventListener('dragleave', (e) => {
  const li = e.target.closest('.task-item');
  if (li) li.classList.remove('drag-over');
});

taskList.addEventListener('drop', (e) => {
  const li = e.target.closest('.task-item');
  if (!li || currentSort !== 'manual' || draggedId === null) return;
  e.preventDefault();
  li.classList.remove('drag-over');
  const targetId = Number(li.dataset.id);
  if (targetId !== draggedId) moveTask(draggedId, targetId);
});

// ============================================================
// 정적 컨트롤 이벤트 연결
// ============================================================

addBtn.addEventListener('click', () => {
  addTask(taskInput.value, categorySelect.value);
  taskInput.value = '';
  taskInput.focus();
});

taskInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    addTask(taskInput.value, categorySelect.value);
    taskInput.value = '';
  }
});

filterBtns.forEach(btn => {
  btn.addEventListener('click', () => setFilter(btn.dataset.filter));
});

sortSelect.addEventListener('change', () => setSortMode(sortSelect.value));

// 검색은 타이핑할 때마다 매번 다시 그리지 않고, 입력이 300ms 동안 멈췄을 때만 적용합니다.
const debouncedSearch = debounce((value) => {
  searchQuery = value;
  render();
}, 300);

searchInput.addEventListener('input', () => {
  debouncedSearch(searchInput.value);
});

clearCompletedBtn.addEventListener('click', clearCompleted);

exportBtn.addEventListener('click', exportTasks);

importBtn.addEventListener('click', () => {
  // 가져오기는 현재 데이터를 통째로 대체하므로, 실수로 데이터를 잃지 않도록
  // 먼저 백업(내보내기)을 원하는지 물어봅니다.
  if (tasks.length > 0) {
    const shouldBackup = confirm(
      '가져오기를 진행하면 현재 목록이 대체됩니다. 계속하기 전에 지금 데이터를 백업(내보내기)할까요?'
    );
    if (shouldBackup) exportTasks();
  }
  importFileInput.click();
});

importFileInput.addEventListener('change', () => {
  const file = importFileInput.files[0];
  if (file) handleImportFile(file);
  importFileInput.value = ''; // 같은 파일을 다시 선택해도 change 이벤트가 발생하도록 초기화
});

themeToggleInput.addEventListener('change', toggleTheme);

// --- 키보드 단축키 ---
document.addEventListener('keydown', (e) => {
  if (!e.altKey) return;

  const key = e.key.toLowerCase();

  if (key === 'n') {
    e.preventDefault();
    taskInput.focus();
  } else if (key === 'd') {
    e.preventDefault();
    toggleTheme();
  } else if (['1', '2', '3', '4'].includes(key)) {
    e.preventDefault();
    setFilter(FILTER_ORDER[Number(key) - 1]);
  }
});

// ============================================================
// 초기화
// ============================================================

sortSelect.value = currentSort;
quoteText.textContent = QUOTES[Math.floor(Math.random() * QUOTES.length)];
applyTheme(loadTheme());
render();
