import Papa from 'papaparse';
import * as XLSX from 'xlsx';

export function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
}

export function exportToCsv(data, filename = 'export.csv') {
    if (!data || data.length === 0) return false;
    const finalFilename = filename.endsWith('.csv') ? filename : `${filename}.csv`;
    const csv = Papa.unparse(data);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    triggerBlobDownload(blob, finalFilename);
    return true;
}

export function exportToJson(data, filename = 'export.json', pretty = true) {
    if (!data || data.length === 0) return false;
    const finalFilename = filename.endsWith('.json') ? filename : `${filename}.json`;
    const jsonStr = pretty ? JSON.stringify(data, null, 2) : JSON.stringify(data);
    const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });
    triggerBlobDownload(blob, finalFilename);
    return true;
}

export function generateMarkdownTable(data) {
    if (!data || data.length === 0) return '';
    const columns = Object.keys(data[0]);

    const headerRow = `| ${columns.join(' | ')} |`;
    const separatorRow = `| ${columns.map(() => '---').join(' | ')} |`;
    const bodyRows = data.map(row => {
        const rowValues = columns.map(col => {
            const val = row[col];
            if (val === null || val === undefined) return '';
            return String(val).replace(/\|/g, '\\|').replace(/\n/g, ' ');
        });
        return `| ${rowValues.join(' | ')} |`;
    });

    return [headerRow, separatorRow, ...bodyRows].join('\n');
}

export function exportToMarkdown(data, filename = 'export.md') {
    if (!data || data.length === 0) return false;
    const finalFilename = filename.endsWith('.md') ? filename : `${filename}.md`;
    const md = generateMarkdownTable(data);
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8;' });
    triggerBlobDownload(blob, finalFilename);
    return true;
}

export function exportToExcel(sheets, filename = 'export.xlsx') {
    const finalFilename = filename.endsWith('.xlsx') ? filename : `${filename}.xlsx`;

    const sheetsList = Array.isArray(sheets) ? sheets : [{ name: 'Data', data: sheets }];
    const validSheets = sheetsList.filter(s => s && Array.isArray(s.data) && s.data.length > 0);

    if (validSheets.length === 0) return false;

    const workbook = XLSX.utils.book_new();

    validSheets.forEach((sheet, idx) => {
        const sheetName = (sheet.name || `Sheet${idx + 1}`).substring(0, 31).replace(/[\\/?*[\]]/g, '_');
        const worksheet = XLSX.utils.json_to_sheet(sheet.data);
        XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
    });

    const excelBuffer = XLSX.write(workbook, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([excelBuffer], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
    triggerBlobDownload(blob, finalFilename);
    return true;
}
