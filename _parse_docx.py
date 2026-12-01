import zipfile, re, sys, os
sys.stdout.reconfigure(encoding='utf-8')
path = r"C:\Users\ASUS\Desktop\初色智校\教培机构管理系统开发实施方案.docx"
z = zipfile.ZipFile(path)
xml = z.read('word/document.xml').decode('utf-8')
# 段落分隔
xml = re.sub(r'</w:p>', '\n', xml)
# 表格单元格用 | 分隔
xml = re.sub(r'</w:tc>', ' | ', xml)
xml = re.sub(r'</w:tr>', '\n', xml)
# 去掉所有标签
text = re.sub(r'<[^>]+>', '', text_placeholder) if False else re.sub(r'<[^>]+>', '', xml)
# 还原实体
text = text.replace('&amp;', '&').replace('&lt;', '<').replace('&gt;', '>').replace('&quot;', '"').replace('&#39;', "'")
# 压缩空行
lines = [ln.rstrip() for ln in text.split('\n')]
lines = [ln for ln in lines if ln.strip()]
out = '\n'.join(lines)
print("总行数:", len(lines))
print("=" * 60)
print(out)