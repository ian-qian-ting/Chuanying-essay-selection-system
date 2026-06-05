/**
 * 腾讯文档同步服务 + Excel教师数据服务
 * 功能：
 * 1. 从Excel读取教师数据（供H5页面显示）
 * 2. 写入学生提交数据到"学生"工作表
 * 
 * 已移除：所有"导师"工作表相关代码
 */

const http = require('http');
const { execSync } = require('child_process');
const path = require('path');
const fs = require('fs');

// 腾讯文档配置
const TENCENT_DOCS = {
    fileId: 'DTnVDWHh1TnBTQUxz',
    studentSheetId: 'BB08J2'    // 学生工作表
};

// Excel文件路径
const EXCEL_FILE_PATH = path.join(__dirname, 'assets', 'file', '导师信息.xlsx');
const READ_EXCEL_SCRIPT = path.join(__dirname, 'read_excel.py');

// 解析请求体
function parseBody(req) {
    return new Promise((resolve, reject) => {
        let body = '';
        req.on('data', chunk => body += chunk);
        req.on('end', () => {
            try {
                resolve(JSON.parse(body));
            } catch (e) {
                reject(e);
            }
        });
        req.on('error', reject);
    });
}

/**
 * 从Excel文件读取教师数据
 */
function readTeachersFromExcel() {
    try {
        if (!fs.existsSync(EXCEL_FILE_PATH)) {
            console.log('Excel文件不存在:', EXCEL_FILE_PATH);
            return null;
        }

        const result = execSync(`python3 "${READ_EXCEL_SCRIPT}" "${EXCEL_FILE_PATH}"`, {
            encoding: 'utf-8'
        });
        
        const data = JSON.parse(result);
        if (data.success && data.teachers && data.teachers.length > 0) {
            console.log(`从Excel加载了 ${data.teachers.length} 位教师`);
            return data.teachers;
        }
        return null;
    } catch (error) {
        console.error('读取Excel失败:', error.message);
        return null;
    }
}

/**
 * 调用mcporter执行腾讯文档API
 */
function callTencentDocs(toolName, args) {
    try {
        const argsJson = JSON.stringify(args).replace(/"/g, '\\"');
        const cmd = `mcporter call "tencent-docs" "${toolName}" --args "${argsJson}"`;
        const result = execSync(cmd, { encoding: 'utf-8', timeout: 30000 });
        return JSON.parse(result);
    } catch (error) {
        console.error(`调用腾讯文档API失败 (${toolName}):`, error.message);
        throw error;
    }
}

/**
 * 获取工作表第一个空行（用于学生提交）
 */
function getFirstEmptyRow() {
    try {
        const data = callTencentDocs('sheet.get_cell_data', {
            file_id: TENCENT_DOCS.fileId,
            sheet_id: TENCENT_DOCS.studentSheetId,
            start_row: 1,
            end_row: 5000,
            start_col: 0,
            end_col: 0,
            return_csv: true
        });
        
        if (!data.csv_data) return 1;
        
        const lines = data.csv_data.split('\n');
        for (let i = 0; i < lines.length; i++) {
            if (!lines[i].trim()) return i + 1;
        }
        return lines.length + 1;
    } catch (error) {
        console.error('查找空行失败:', error.message);
        return 1;
    }
}

/**
 * 同步学生提交数据到腾讯文档
 */
function syncToTencentDocs(data) {
    try {
        const targetRow = getFirstEmptyRow();
        
        const values = [
            { row: targetRow, col: 0, value_type: 'STRING', string_value: data.studentId },
            { row: targetRow, col: 1, value_type: 'STRING', string_value: data.name },
            { row: targetRow, col: 2, value_type: 'STRING', string_value: data.class },
            { row: targetRow, col: 3, value_type: 'STRING', string_value: data.selections[0] || '' },
            { row: targetRow, col: 4, value_type: 'STRING', string_value: data.selections[1] || '' },
            { row: targetRow, col: 5, value_type: 'STRING', string_value: data.selections[2] || '' },
            { row: targetRow, col: 6, value_type: 'STRING', string_value: data.timestamp }
        ];
        
        callTencentDocs('sheet.set_range_value', {
            file_id: TENCENT_DOCS.fileId,
            sheet_id: TENCENT_DOCS.studentSheetId,
            values: values
        });
        
        console.log(`✅ 学生数据写入第 ${targetRow + 1} 行`);
        
        return { success: true, row: targetRow + 1 };
    } catch (error) {
        console.error('同步失败:', error.message);
        return { success: false, error: error.message };
    }
}

// 创建HTTP服务器
const server = http.createServer(async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    
    if (req.method === 'OPTIONS') {
        res.writeHead(204);
        res.end();
        return;
    }
    
    // 获取教师数据API
    if (req.method === 'GET' && req.url === '/api/teachers') {
        const teachers = readTeachersFromExcel();
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({
            source: teachers ? 'excel' : 'default',
            teachers: teachers
        }));
        return;
    }
    
    // 腾讯文档同步API（学生提交）
    if (req.method === 'POST' && req.url === '/api/sync-tencent-docs') {
        try {
            const body = await parseBody(req);
            
            if (body.action === 'sync' && body.data) {
                const result = syncToTencentDocs(body.data);
                res.writeHead(200, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify(result));
            } else {
                res.writeHead(400, { 'Content-Type': 'application/json' });
                res.end(JSON.stringify({ error: 'Unknown action' }));
            }
        } catch (error) {
            res.writeHead(500, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: error.message }));
        }
        return;
    }
    
    // 状态查询
    if (req.method === 'GET' && req.url === '/api/status') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ 
            status: 'ok',
            excelFile: EXCEL_FILE_PATH,
            excelExists: fs.existsSync(EXCEL_FILE_PATH),
            config: TENCENT_DOCS,
            document: 'https://docs.qq.com/sheet/DTnVDWHh1TnBTQUxz'
        }));
        return;
    }
    
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Not found' }));
});

const PORT = 3000;
server.listen(PORT, () => {
    console.log(`✅ 服务已启动（仅保留"学生"工作表功能）`);
    console.log(`📊 文档: https://docs.qq.com/sheet/DTnVDWHh1TnBTQUxz`);
    console.log(`📋 教师API: http://localhost:${PORT}/api/teachers`);
    console.log(`🔗 同步API: http://localhost:${PORT}/api/sync-tencent-docs`);
    console.log(`📁 Excel文件: ${EXCEL_FILE_PATH}`);
    console.log(`\n按 Ctrl+C 停止服务`);
});
