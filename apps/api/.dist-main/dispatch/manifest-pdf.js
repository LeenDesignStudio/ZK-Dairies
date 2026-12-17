function escapePdf(text) {
    return text.replaceAll('\\', '\\\\').replaceAll('(', '\\(').replaceAll(')', '\\)');
}
function latin(text) {
    return [...text].map((char) => (char.charCodeAt(0) < 32 || char.charCodeAt(0) > 126 ? '?' : char)).join('');
}
/** A text PDF whose xref matches the bytes, so a browser can open it. */
export function manifestPdf(lines) {
    const pageSize = 42;
    const source = lines.length > 0 ? [...lines] : [''];
    const chunks = [];
    for (let index = 0; index < source.length; index += pageSize) {
        chunks.push(source.slice(index, index + pageSize).map((line) => latin(line)));
    }
    const objects = [];
    const pages = [];
    let nextId = 3;
    for (const chunk of chunks) {
        const contentId = nextId;
        const pageId = nextId + 1;
        nextId += 2;
        const commands = ['BT', '/F1 11 Tf', '48 800 Td', '14 TL'];
        for (const line of chunk) {
            commands.push(`(${escapePdf(line)}) Tj`, 'T*');
        }
        commands.push('ET');
        pages.push({ contentId, pageId, stream: commands.join('\n') });
    }
    const fontId = nextId;
    const pageIds = pages.map((page) => page.pageId);
    for (const page of pages) {
        objects[page.contentId] =
            `${page.contentId} 0 obj\n<< /Length ${page.stream.length} >>\nstream\n${page.stream}\nendstream\nendobj\n`;
        objects[page.pageId] =
            `${page.pageId} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents ${page.contentId} 0 R /Resources << /Font << /F1 ${fontId} 0 R >> >> >>\nendobj\n`;
    }
    const kids = pageIds.map((id) => `${id} 0 R`).join(' ');
    objects[1] = '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n';
    objects[2] = `2 0 obj\n<< /Type /Pages /Count ${pageIds.length} /Kids [${kids}] >>\nendobj\n`;
    objects[fontId] = `${fontId} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n`;
    const header = '%PDF-1.4\n';
    const offsets = [0];
    let cursor = header.length;
    let body = '';
    for (let id = 1; id <= fontId; id += 1) {
        const object = objects[id] ?? `${id} 0 obj\n<< >>\nendobj\n`;
        offsets[id] = cursor;
        body += object;
        cursor += object.length;
    }
    const xrefStart = cursor;
    let xref = `xref\n0 ${fontId + 1}\n0000000000 65535 f \n`;
    for (let id = 1; id <= fontId; id += 1) {
        xref += `${String(offsets[id] ?? 0).padStart(10, '0')} 00000 n \n`;
    }
    const trailer = `trailer\n<< /Size ${fontId + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
    return new TextEncoder().encode(`${header}${body}${xref}${trailer}`);
}
//# sourceMappingURL=manifest-pdf.js.map