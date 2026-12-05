export const OFFICE_HELPER_SCRIPT = String.raw`# -*- coding: utf-8 -*-
import sys
import json
import os
import traceback

import pythoncom
import win32com.client as win32


def write_result(path, payload):
    with open(path, 'w', encoding='utf-8') as handle:
        json.dump(payload, handle, ensure_ascii=False)


def require(req, key):
    value = req.get(key)
    if value is None or str(value).strip() == '':
        raise ValueError('missing ' + key)
    return value


def word_app():
    app = win32.DispatchEx('Word.Application')
    app.Visible = False
    app.DisplayAlerts = 0
    try:
        app.AutomationSecurity = 3
    except Exception:
        pass
    return app


def word_create(req):
    output = require(req, 'output')
    os.makedirs(os.path.dirname(output), exist_ok=True)
    app = word_app()
    doc = None
    try:
        doc = app.Documents.Add()
        text = ''
        if req.get('title'):
            text += str(req.get('title')) + '\n\n'
        text += str(req.get('content', ''))
        doc.Content.Text = text
        doc.SaveAs2(output, FileFormat=16)
        return {'output': output}
    finally:
        try:
            if doc is not None:
                doc.Close(False)
        finally:
            app.Quit()


def word_fill(req):
    template = require(req, 'template')
    output = require(req, 'output')
    os.makedirs(os.path.dirname(output), exist_ok=True)
    app = word_app()
    doc = None
    try:
        doc = app.Documents.Open(template)
        for key, value in (req.get('replacements') or {}).items():
            find = doc.Content.Find
            find.Execute(str(key), False, False, False, False, False, True, 1, False, str(value), 2)
        doc.SaveAs2(output, FileFormat=16)
        return {'output': output}
    finally:
        try:
            if doc is not None:
                doc.Close(False)
        finally:
            app.Quit()


def word_pdf(req):
    source = require(req, 'file')
    output = require(req, 'output')
    os.makedirs(os.path.dirname(output), exist_ok=True)
    app = word_app()
    doc = None
    try:
        doc = app.Documents.Open(source, ReadOnly=True)
        doc.ExportAsFixedFormat(output, 17)
        return {'output': output}
    finally:
        try:
            if doc is not None:
                doc.Close(False)
        finally:
            app.Quit()


def excel_app():
    app = win32.DispatchEx('Excel.Application')
    app.Visible = False
    app.DisplayAlerts = False
    try:
        app.AutomationSecurity = 3
    except Exception:
        pass
    return app


def excel_create(req):
    output = require(req, 'output')
    os.makedirs(os.path.dirname(output), exist_ok=True)
    app = excel_app()
    workbook = None
    try:
        workbook = app.Workbooks.Add()
        sheet = workbook.Worksheets(1)
        sheet.Name = req.get('sheetName') or 'Sheet1'
        rows = req.get('rows') or []
        for row_index, row in enumerate(rows, 1):
            for col_index, value in enumerate(row, 1):
                sheet.Cells(row_index, col_index).Value = value
        workbook.SaveAs(output, FileFormat=51)
        return {'output': output}
    finally:
        try:
            if workbook is not None:
                workbook.Close(False)
        finally:
            app.Quit()


def excel_read(req):
    source = require(req, 'file')
    app = excel_app()
    workbook = None
    try:
        workbook = app.Workbooks.Open(source, ReadOnly=True)
        sheet = workbook.Worksheets(req.get('sheet') or 1)
        values = sheet.UsedRange.Value
        rows = []
        if values is not None:
            if not isinstance(values, tuple):
                rows = [[values]]
            elif len(values) > 0 and isinstance(values[0], tuple):
                rows = [list(row) for row in values]
            else:
                rows = [list(values)]
        rows = [['' if value is None else str(value) for value in row] for row in rows]
        name = sheet.Name
        return {'rows': rows, 'sheet': name}
    finally:
        try:
            if workbook is not None:
                workbook.Close(False)
        finally:
            app.Quit()


def ppt_app():
    app = win32.DispatchEx('PowerPoint.Application')
    app.Visible = True
    try:
        app.DisplayAlerts = 1
    except Exception:
        pass
    return app


def close_powerpoint(presentation, app):
    # PowerPoint can report a COM error from Close() after SaveAs() even when
    # the target file was written successfully. Do not turn that cleanup error
    # into a failed task; try both close and quit, and let the caller verify the
    # output file.
    if presentation is not None:
        try:
            try:
                presentation.Saved = True
            except Exception:
                pass
            try:
                presentation.Close()
            except Exception:
                pass
        finally:
            try:
                app.Quit()
            except Exception:
                pass


def ppt_create_com(req):
    output = require(req, 'output')
    os.makedirs(os.path.dirname(output), exist_ok=True)
    app = ppt_app()
    presentation = None
    try:
        presentation = app.Presentations.Add()
        title_slide = presentation.Slides.Add(1, 1)
        title_slide.Shapes.Title.TextFrame.TextRange.Text = str(req.get('title', ''))
        index = 2
        for item in req.get('slides') or []:
            slide = presentation.Slides.Add(index, 2)
            slide.Shapes.Title.TextFrame.TextRange.Text = str(item.get('title', ''))
            bullets = item.get('bullets') or []
            if bullets:
                slide.Shapes.Placeholders(2).TextFrame.TextRange.Text = '\n'.join(str(b) for b in bullets)
            index += 1
        presentation.SaveAs(output, 24)
        if not os.path.exists(output) or os.path.getsize(output) == 0:
            raise RuntimeError('PowerPoint did not write the output file')
        return {'output': output}
    finally:
        close_powerpoint(presentation, app)


def ppt_create(req):
    output = require(req, 'output')
    os.makedirs(os.path.dirname(output), exist_ok=True)
    try:
        from pptx import Presentation
        from pptx.util import Inches, Pt
        from pptx.dml.color import RGBColor
        from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
        from pptx.enum.shapes import MSO_SHAPE
        from datetime import date
    except Exception:
        # Keep the old COM path usable on machines without python-pptx.
        return ppt_create_com(req)

    themes = {
        'jade': {'ink': '15251D', 'accent': '2F6B58', 'gold': 'B79A63',
                 'cream': 'F7F3E9', 'paper': 'FFFDF8', 'muted': '6D786F',
                 'line': 'D8CEBA', 'ring': '2F6B58', 'card': '1B2B22', 'cardLine': '3E4D42'},
        'ink': {'ink': '111111', 'accent': '3B3B3B', 'gold': 'B08D57',
                'cream': 'F4F2ED', 'paper': 'FFFFFF', 'muted': '6B6B6B',
                'line': 'D9D2C4', 'ring': '3B3B3B', 'card': '1F1F1F', 'cardLine': '444444'},
        'blue': {'ink': '0B1F33', 'accent': '1F5C88', 'gold': 'D6A756',
                 'cream': 'F3F6FA', 'paper': 'FFFFFF', 'muted': '5F7180',
                 'line': 'D5DEE7', 'ring': '1F5C88', 'card': '132C45', 'cardLine': '2A4662'},
        'sand': {'ink': '382B22', 'accent': '7A5A44', 'gold': 'C58C5A',
                 'cream': 'FAF3E8', 'paper': 'FFFDF8', 'muted': '7B6A5E',
                 'line': 'E2D5C4', 'ring': '7A5A44', 'card': '4A3B30', 'cardLine': '665343'},
    }
    palette = themes.get(str(req.get('theme') or 'jade').lower(), themes['jade'])
    INK = palette['ink']
    JADE = palette['accent']
    GOLD = palette['gold']
    CREAM = palette['cream']
    PAPER = palette['paper']
    MUTED = palette['muted']
    LINE = palette['line']
    WHITE = 'FFFFFF'

    def C(value):
        return RGBColor.from_string(value)

    def set_font(run, size, bold=False, color=INK):
        run.font.size = Pt(size)
        run.font.bold = bold
        run.font.color.rgb = C(color)
        run.font.name = 'Microsoft YaHei'

    def add_rect(sl, x, y, w, h, fill, line=None, rounded=False):
        shape = sl.shapes.add_shape(
            MSO_SHAPE.ROUNDED_RECTANGLE if rounded else MSO_SHAPE.RECTANGLE,
            Inches(x), Inches(y), Inches(w), Inches(h),
        )
        shape.fill.solid()
        shape.fill.fore_color.rgb = C(fill)
        if line:
            shape.line.color.rgb = C(line)
            shape.line.width = Pt(0.75)
        else:
            shape.line.fill.background()
        return shape

    def add_text(sl, text, x, y, w, h, size=20, bold=False, color=INK,
                 align=PP_ALIGN.LEFT, anchor=MSO_ANCHOR.TOP, spacing=1.0):
        box = sl.shapes.add_textbox(Inches(x), Inches(y), Inches(w), Inches(h))
        tf = box.text_frame
        tf.clear()
        tf.word_wrap = True
        tf.margin_left = 0
        tf.margin_right = 0
        tf.margin_top = 0
        tf.margin_bottom = 0
        tf.vertical_anchor = anchor
        p = tf.paragraphs[0]
        p.alignment = align
        p.space_after = Pt(0)
        p.line_spacing = spacing
        r = p.add_run()
        r.text = text
        set_font(r, size, bold, color)
        return box

    def add_ring(sl, x, y, d, line, width=0.8):
        shape = sl.shapes.add_shape(MSO_SHAPE.OVAL, Inches(x), Inches(y), Inches(d), Inches(d))
        shape.fill.background()
        shape.line.color.rgb = C(line)
        shape.line.width = Pt(width)
        return shape

    def add_dot(sl, x, y, d, fill):
        shape = sl.shapes.add_shape(MSO_SHAPE.OVAL, Inches(x), Inches(y), Inches(d), Inches(d))
        shape.fill.solid()
        shape.fill.fore_color.rgb = C(fill)
        shape.line.fill.background()
        return shape

    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank = prs.slide_layouts[6]
    title = str(req.get('title') or 'Presentation')
    slides = [item for item in (req.get('slides') or []) if isinstance(item, dict)]
    total = len(slides)

    # Cover
    slide = prs.slides.add_slide(blank)
    background = slide.background.fill
    background.solid()
    background.fore_color.rgb = C(INK)
    add_rect(slide, 0, 0, 0.16, 7.5, GOLD)
    add_text(slide, 'AGENT OS  /  PRESENTATION', 0.85, 0.65, 7, 0.3, 11, True, GOLD)
    add_text(slide, title, 0.85, 1.7, 11.4, 1.5, 38 if len(title) < 34 else 31, True, WHITE)
    add_rect(slide, 0.88, 3.52, 2.0, 0.04, GOLD)
    subtitle = str(req.get('subtitle') or 'A clear plan. A stronger resolve.')
    add_text(slide, subtitle, 0.88, 3.82, 9.6, 0.5, 17, False, 'D9D2C0')
    add_text(slide, date.today().strftime('%Y.%m.%d'), 0.88, 6.62, 3, 0.3, 11, False, 'A99C82')
    add_text(slide, '01', 11.55, 0.5, 1.1, 0.8, 44, True, '3A443B', PP_ALIGN.RIGHT)
    for i, d in enumerate([4.9, 3.7, 2.5]):
        add_ring(slide, 9.1 + i * 0.35, 2.2 + i * 0.35, d, GOLD, 0.7)

    for idx, item in enumerate(slides, 1):
        slide = prs.slides.add_slide(blank)
        closing = idx == total and total > 1
        background = slide.background.fill
        background.solid()
        background.fore_color.rgb = C(INK if closing else CREAM)
        add_rect(slide, 0, 0, 0.12, 7.5, GOLD if closing else JADE)
        add_rect(slide, 0.55, 0.55, 0.42, 0.06, GOLD)
        add_text(slide, f'{idx + 1:02d}  /  {total + 1:02d}', 0.55, 0.78, 2.2, 0.25, 10, True,
                 'A99C82' if closing else MUTED)
        heading = str(item.get('title') or '')
        add_text(slide, heading, 0.85, 1.38, 9.9, 1.1,
                 32 if len(heading) < 28 else 27, True, WHITE if closing else INK)
        add_text(slide, f'0{idx}', 11.15, 0.5, 1.2, 0.8, 42, True,
                 '2F3D34' if closing else 'E4DAC6', PP_ALIGN.RIGHT)
        add_rect(slide, 0.88, 2.62, 1.35, 0.035, GOLD if closing else JADE)

        bullets = [str(b) for b in (item.get('bullets') or []) if str(b).strip()]
        if bullets:
            box_h = min(3.6, 0.58 * len(bullets) + 0.2)
            add_rect(slide, 0.86, 2.82, 10.95, box_h + 0.38,
                     palette['card'] if closing else PAPER,
                     palette['cardLine'] if closing else LINE, True)
            maxlen = max(len(b) for b in bullets)
            fs = 22 if maxlen < 55 and len(bullets) <= 4 else 19 if maxlen < 80 else 17
            tf = slide.shapes.add_textbox(Inches(1.15), Inches(3.02), Inches(10.2), Inches(box_h)).text_frame
            tf.clear()
            tf.word_wrap = True
            tf.margin_left = 0
            tf.margin_right = 0
            tf.margin_top = 0
            tf.margin_bottom = 0
            for j, bullet in enumerate(bullets):
                p = tf.paragraphs[0] if j == 0 else tf.add_paragraph()
                p.space_after = Pt(12)
                p.line_spacing = 1.08
                r = p.add_run()
                r.text = '•  ' + bullet
                set_font(r, fs, False, WHITE if closing else INK)
            notes = slide.notes_slide.notes_text_frame
            notes.text = '; '.join(bullets)

        motif = 'E8DFC9' if closing else palette['ring']
        add_ring(slide, 11.85, 4.85, 1.2, motif, 1.0)
        add_dot(slide, 12.18, 5.15, 0.3, GOLD)
        add_rect(slide, 0.55, 7.02, 11.9, 0.01, palette['cardLine'] if closing else LINE)
        add_text(slide, f'Agent OS  ·  {title[:42]}', 0.55, 7.12, 8.5, 0.22, 9, False,
                 'A99C82' if closing else MUTED)
        add_text(slide, f'{idx + 1:02d}', 11.95, 7.12, 0.6, 0.22, 9, True,
                 'A99C82' if closing else MUTED, PP_ALIGN.RIGHT)

    prs.save(output)
    if not os.path.exists(output) or os.path.getsize(output) == 0:
        raise RuntimeError('python-pptx did not write the output file')
    return {'output': output}


def ppt_pdf(req):
    source = require(req, 'file')
    output = require(req, 'output')
    os.makedirs(os.path.dirname(output), exist_ok=True)
    app = ppt_app()
    presentation = None
    try:
        presentation = app.Presentations.Open(source, True, False, False)
        presentation.SaveAs(output, 32)
        if not os.path.exists(output) or os.path.getsize(output) == 0:
            raise RuntimeError('PowerPoint did not write the PDF file')
        return {'output': output}
    finally:
        close_powerpoint(presentation, app)


def main():
    pythoncom.CoInitialize()
    request_path = sys.argv[1]
    response_path = sys.argv[2]
    try:
        with open(request_path, 'r', encoding='utf-8') as handle:
            request = json.load(handle)
        action = request.get('action')
        if action == 'word_create':
            data = word_create(request)
        elif action == 'word_fill':
            data = word_fill(request)
        elif action == 'word_pdf':
            data = word_pdf(request)
        elif action == 'excel_create':
            data = excel_create(request)
        elif action == 'excel_read':
            data = excel_read(request)
        elif action == 'ppt_create':
            data = ppt_create(request)
        elif action == 'ppt_pdf':
            data = ppt_pdf(request)
        else:
            raise ValueError('unknown action: ' + str(action))
        write_result(response_path, {'ok': True, 'data': data})
    except Exception as exc:
        write_result(response_path, {'ok': False, 'error': str(exc), 'trace': traceback.format_exc()})
    finally:
        pythoncom.CoUninitialize()


if __name__ == '__main__':
    main()
`
