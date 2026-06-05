// 当前选中的教师
let selectedTeachers = [];
let teachers = [];
// 当前提交的结果
let currentResult = null;

// 腾讯文档配置
const TENCENT_DOCS = {
    fileId: 'DTnVDWHh1TnBTQUxz',
    sheetId: 'BB08J2',
    enabled: true
};

// 初始化
document.addEventListener('DOMContentLoaded', function() {
    console.log('[初始化] 页面加载完成');
    checkServerStatus();
    loadTeachersFromServer();
});

// 检查服务器状态
async function checkServerStatus() {
    const statusEl = document.getElementById('serverStatus');
    try {
        const response = await fetch('http://localhost:3000/api/status');
        if (response.ok) {
            const data = await response.json();
            console.log('✅ 服务器连接正常:', data);
            if (statusEl) {
                statusEl.textContent = '🟢 服务器已连接';
                statusEl.className = 'status-connected';
            }
        }
    } catch (error) {
        console.error('❌ 服务器连接失败:', error);
        if (statusEl) {
            statusEl.textContent = '🔴 服务器未连接 - 请启动 server.js';
            statusEl.className = 'status-disconnected';
        }
        showToast('无法连接服务器，请确认 server.js 已启动！', 'error');
    }
}

// 从服务器加载教师数据（优先从Excel读取，失败则用默认数据）
async function loadTeachersFromServer() {
    try {
        console.log('[加载教师] 正在从服务器加载教师数据...');
        const response = await fetch('http://localhost:3000/api/teachers');
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        
        const data = await response.json();
        console.log('[加载教师] 服务器返回数据:', data);
        
        if (data.teachers && data.teachers.length > 0) {
            teachers = data.teachers.map((t, index) => ({
                id: index + 1,
                name: t.name || '',
                title: t.title || '',
                research: t.research || '',
                creative: t.creative || '',
                hasDesign: t.hasDesign || ''
            }));
            console.log(`✅ 从${data.source === 'excel' ? 'Excel' : '默认'}加载了 ${teachers.length} 位教师`);
            console.log('[加载教师] 教师数据:', teachers);
        } else {
            console.warn('[加载教师] 服务器返回空数据，使用默认数据');
            teachers = [...defaultTeachers];
        }
    } catch (error) {
        console.error('❌ 从服务器加载教师数据失败，使用默认数据:', error);
        showToast('无法加载教师数据，使用默认数据', 'error');
        teachers = [...defaultTeachers];
    }
    
    loadTeachersToUI();
}

// 从本地存储加载教师数据（备用）
function loadTeachers() {
    try {
        const stored = localStorage.getItem('teachers');
        if (stored) {
            const parsed = JSON.parse(stored);
            if (Array.isArray(parsed) && parsed.length > 0) {
                return parsed;
            }
        }
    } catch (e) {
        console.error('加载教师数据失败:', e);
    }
    return [...defaultTeachers];
}

// 保存教师数据到本地存储
function saveTeachers(teachers) {
    localStorage.setItem('teachers', JSON.stringify(teachers));
}

// 从本地存储加载提交结果
function loadResults() {
    try {
        const stored = localStorage.getItem('selectionResults');
        if (stored) {
            return JSON.parse(stored);
        }
    } catch (e) {
        console.error('加载结果失败:', e);
    }
    return [];
}

// 保存提交结果到本地存储
function saveResults(results) {
    localStorage.setItem('selectionResults', JSON.stringify(results));
}

// 生成唯一ID
function generateId() {
    return Date.now().toString(36) + Math.random().toString(36).substr(2);
}

// 加载教师到界面
function loadTeachersToUI() {
    const grid = document.getElementById('teacherGrid');
    
    if (!grid) {
        console.error('❌ 找不到 teacherGrid 元素');
        return;
    }
    
    grid.innerHTML = '';
    
    if (teachers.length === 0) {
        grid.innerHTML = '<div class="empty-state"><p>暂无导师信息</p></div>';
        return;
    }
    
    console.log(`[加载UI] 正在加载 ${teachers.length} 位导师到界面`);
    
    teachers.forEach(teacher => {
        const card = createTeacherCard(teacher);
        grid.appendChild(card);
    });
    
    console.log('✅ 已加载', teachers.length, '位导师到界面');
}

// 创建教师卡片
function createTeacherCard(teacher) {
    const card = document.createElement('div');
    card.className = 'teacher-card';
    card.dataset.id = teacher.id;
    card.onclick = () => toggleTeacherSelection(teacher);
    
    // 构建信息展示（按照用户需求：姓名、能否带毕业设计、科研方向、创作方向）
    const researchHtml = teacher.research ? `<p class="research">科研方向（毕业论文）：${teacher.research}</p>` : '<p class="research">科研方向（毕业论文）：—</p>';
    const creativeHtml = teacher.creative ? `<p class="creative">创作方向（毕业设计）：${teacher.creative}</p>` : '<p class="creative">创作方向（毕业设计）：—</p>';
    const designText = teacher.hasDesign ? `能否带毕业设计：${teacher.hasDesign}` : '能否带毕业设计：—';
    
    card.innerHTML = `
        <div class="check-icon">✓</div>
        <h3>${teacher.name}</h3>
        <span class="title">${teacher.title}</span>
        <p class="has-design">${designText}</p>
        ${researchHtml}
        ${creativeHtml}
    `;
    
    return card;
}

// 切换教师选择状态
function toggleTeacherSelection(teacher) {
    const card = document.querySelector(`.teacher-card[data-id="${teacher.id}"]`);
    
    if (selectedTeachers.find(t => t.id === teacher.id)) {
        selectedTeachers = selectedTeachers.filter(t => t.id !== teacher.id);
        card.classList.remove('selected');
        updatePriorityBadges();
    } else {
        if (selectedTeachers.length >= 3) {
            showToast('最多只能选择3位导师！', 'error');
            return;
        }
        selectedTeachers.push(teacher);
        card.classList.add('selected');
        updatePriorityBadges();
    }
    
    updateSelectionCount();
}

// 更新优先级标记
function updatePriorityBadges() {
    document.querySelectorAll('.teacher-card').forEach(card => {
        const existingBadge = card.querySelector('.priority');
        if (existingBadge) existingBadge.remove();
    });
    
    selectedTeachers.forEach((teacher, index) => {
        const card = document.querySelector(`.teacher-card[data-id="${teacher.id}"]`);
        if (card) {
            const badge = document.createElement('span');
            badge.className = 'priority';
            badge.textContent = index + 1;
            card.appendChild(badge);
        }
    });
}

// 更新选择计数
function updateSelectionCount() {
    const countEl = document.getElementById('selectedCount');
    if (countEl) {
        countEl.textContent = selectedTeachers.length;
    }
}

// 重置选择
function resetSelection() {
    selectedTeachers = [];
    document.querySelectorAll('.teacher-card').forEach(card => {
        card.classList.remove('selected');
        const badge = card.querySelector('.priority');
        if (badge) badge.remove();
    });
    updateSelectionCount();
}

// 重置学生信息表单
function resetStudentForm() {
    document.getElementById('name').value = '';
    document.getElementById('class').value = '';
    document.getElementById('studentId').value = '';
}

// 提交选择
async function submitSelection() {
    const name = document.getElementById('name').value.trim();
    const className = document.getElementById('class').value;
    const studentId = document.getElementById('studentId').value.trim();
    
    if (!name || !className || !studentId) {
        showToast('请填写完整的学生信息！', 'error');
        return;
    }
    
    if (selectedTeachers.length === 0) {
        showToast('请至少选择一位导师！', 'error');
        return;
    }
    
    if (studentId.length !== 10) {
        showToast('学号必须是10位！', 'error');
        return;
    }
    
    const selections = selectedTeachers.map(t => t.name);
    const timestamp = new Date().toLocaleString('zh-CN');
    
    const result = {
        id: generateId(),
        studentId,
        name,
        class: className,
        selections,
        timestamp
    };
    
    console.log('[提交] 正在提交:', result);
    
    // 保存到本地
    const results = loadResults();
    results.unshift(result);
    saveResults(results);
    
    // 更新UI
    currentResult = result;
    showCurrentResult(result);
    
    // 同步到腾讯文档
    if (TENCENT_DOCS.enabled) {
        await syncToTencentDocs(result);
    }
    
    // 重置表单和选择
    resetStudentForm();
    resetSelection();
    
    showToast('提交成功！', 'success');
}

// 显示当前提交结果
function showCurrentResult(result) {
    const section = document.getElementById('resultsSection');
    const tbody = document.getElementById('resultsBody');
    
    if (!section || !tbody) return;
    
    section.style.display = 'block';
    tbody.innerHTML = '';
    
    const row = document.createElement('tr');
    row.innerHTML = `
        <td>${result.studentId}</td>
        <td>${result.name}</td>
        <td>${result.class}</td>
        <td>${result.selections[0] || '—'}</td>
        <td>${result.selections[1] || '—'}</td>
        <td>${result.selections[2] || '—'}</td>
        <td>${result.timestamp}</td>
    `;
    tbody.appendChild(row);
}

// 查看所有结果
function viewResults() {
    const results = loadResults();
    
    if (results.length === 0) {
        showToast('暂无提交记录', 'info');
        return;
    }
    
    const section = document.getElementById('resultsSection');
    const tbody = document.getElementById('resultsBody');
    
    if (!section || !tbody) return;
    
    section.style.display = 'block';
    tbody.innerHTML = '';
    
    results.forEach(result => {
        const row = document.createElement('tr');
        row.innerHTML = `
            <td>${result.studentId}</td>
            <td>${result.name}</td>
            <td>${result.class}</td>
            <td>${result.selections[0] || '—'}</td>
            <td>${result.selections[1] || '—'}</td>
            <td>${result.selections[2] || '—'}</td>
            <td>${result.timestamp}</td>
        `;
        tbody.appendChild(row);
    });
}

// 同步到腾讯文档
async function syncToTencentDocs(result) {
    try {
        console.log('[同步] 正在同步到腾讯文档...');
        
        const response = await fetch('http://localhost:3000/api/sync-tencent-docs', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                action: 'sync',
                data: result
            })
        });
        
        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`);
        }
        
        const data = await response.json();
        console.log('✅ 同步成功:', data);
        
    } catch (error) {
        console.error('❌ 同步失败:', error);
        showToast('同步到腾讯文档失败，但本地已保存', 'error');
    }
}

// 显示Toast消息
function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    const toastMessage = document.getElementById('toastMessage');
    
    if (!toast || !toastMessage) return;
    
    toastMessage.textContent = message;
    toast.className = `toast toast-${type}`;
    toast.classList.add('show');
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}
