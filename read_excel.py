#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""读取导师信息Excel文件，动态匹配表头"""

import openpyxl
import sys
import json
import re
import os

def normalize_text(text):
    """标准化文本，用于匹配表头：移除空格、括号内容"""
    if not text:
        return ''
    text = str(text).strip()
    # 移除所有空格
    text = re.sub(r'\s+', '', text)
    # 移除括号及其内容，如（毕业论文）
    text = re.sub(r'[（(].*?[）)]', '', text)
    return text

def find_column_by_keywords(headers, keywords):
    """根据关键词查找列索引（任意关键词匹配即返回）"""
    for i, header in enumerate(headers):
        norm = normalize_text(header)
        # 任意关键词匹配即可
        if any(kw in norm for kw in keywords):
            return i
    return -1

def read_teachers(excel_path):
    """从Excel读取教师数据"""
    try:
        # 展开用户目录
        excel_path = os.path.expanduser(excel_path)
        
        if not os.path.exists(excel_path):
            return {'success': False, 'error': f'文件不存在: {excel_path}'}
        
        wb = openpyxl.load_workbook(excel_path, data_only=True)
        ws = wb.active
        
        # 读取表头（第1行）
        header_row = []
        for cell in ws[1]:
            header_row.append(cell.value if cell.value is not None else '')
        
        # 动态查找各列位置
        col_name = find_column_by_keywords(header_row, ['姓名', '名字', 'name'])
        col_employee_id = find_column_by_keywords(header_row, ['工号', 'employee', '编号'])
        col_title = find_column_by_keywords(header_row, ['职称', '职务', 'title'])
        col_phone = find_column_by_keywords(header_row, ['联系电话', '电话', '手机', 'phone', 'contact'])
        col_research = find_column_by_keywords(header_row, ['科研', '研究', '毕业论文'])
        col_creative = find_column_by_keywords(header_row, ['创作', '设计', '毕业设计'])
        col_has_design = find_column_by_keywords(header_row, ['毕业设计', '带毕设', '可带', '是否'])
        
        print(f"检测到的列: 姓名={col_name}, 工号={col_employee_id}, 职称={col_title}, 电话={col_phone}, 科研={col_research}, 创作={col_creative}, 毕设={col_has_design}", file=sys.stderr)
        
        # 读取数据行
        teachers = []
        for row in ws.iter_rows(min_row=2, values_only=True):
            # 获取姓名（姓名列必须存在）
            if col_name < 0 or col_name >= len(row):
                continue
            name = row[col_name]
            if not name or str(name).strip() == '':
                continue  # 跳过姓名为空的行
            
            # 读取各列数据（不存在则为空字符串）
            def safe_get(col_idx):
                if col_idx < 0 or col_idx >= len(row):
                    return ''
                val = row[col_idx]
                return str(val).strip() if val else ''
            
            teachers.append({
                'name': safe_get(col_name),
                'employeeId': safe_get(col_employee_id),
                'title': safe_get(col_title),
                'phone': safe_get(col_phone),
                'research': safe_get(col_research),
                'creative': safe_get(col_creative),
                'hasDesign': safe_get(col_has_design)
            })
        
        return {'success': True, 'teachers': teachers}
    except Exception as e:
        import traceback
        traceback.print_exc()
        return {'success': False, 'error': str(e)}

if __name__ == '__main__':
    if len(sys.argv) < 2:
        print(json.dumps({'success': False, 'error': '缺少Excel文件路径参数'}))
        sys.exit(1)
    
    excel_path = sys.argv[1]
    result = read_teachers(excel_path)
    print(json.dumps(result, ensure_ascii=False))
