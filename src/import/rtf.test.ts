import { describe, expect, it } from "vitest";
import { rtfToHtml, rtfToParas, rtfToText } from "./rtf";

// The shape Scrivener 3 writes on a Mac (Cocoa RTF).
const cocoa = String.raw`{\rtf1\ansi\ansicpg1252\cocoartf2761
\cocoatextscaling0\cocoaplatform0{\fonttbl\f0\fnil\fcharset0 Palatino-Roman;\f1\fnil\fcharset0 Palatino-Italic;}
{\colortbl;\red255\green255\blue255;}
{\*\expandedcolortbl;;}
\pard\tx360\fi360\sl264\slmult1\pardirnatural\partightenfactor0

\f0\fs26 \cf0 La bora soffiava sul molo, e Caterina disse: \'abNon \'e8 ancora l\'92ora\'bb.\
\pard\fi360\partightenfactor0

\f1\i \cf0 Il faro
\f0\i0  era spento \'97 da tre notti.\
\
Bruno \b non\b0  guard\u242 \'f2 il mare.}`;

describe("RTF", () => {
  it("reads Scrivener's Cocoa RTF: paragraphs, accents from the code page, italics and bold", () => {
    const paras = rtfToParas(cocoa);
    expect(paras.map((p) => p.text)).toEqual([
      "La bora soffiava sul molo, e Caterina disse: «Non è ancora l’ora».",
      "Il faro era spento — da tre notti.",
      "Bruno non guardò il mare.",
    ]);
    expect(paras[1].html).toBe("<em>Il faro</em> era spento — da tre notti.");
    expect(paras[2].html).toBe("Bruno <strong>non</strong> guardò il mare.");
  });

  it("turns footnotes into notes and skips what is not text", () => {
    const rtf = String.raw`{\rtf1\ansi{\info{\title Titolo}}{\*\generator Word;}Una frase{\super\chftn}{\footnote\pard\plain{\super\chftn} Fonte: Archivio di Stato, 1923.}\par Seconda\line riga\par}`;
    const paras = rtfToParas(rtf);
    expect(paras).toHaveLength(2);
    expect(paras[0].text).toBe("Una frase");
    expect(paras[0].notes).toBe(1);
    expect(paras[0].html).toContain('data-note="Fonte: Archivio di Stato, 1923."');
    expect(paras[1].html).toBe("Seconda<br>riga");
  });

  it("reads \\u with negative values and its fallback, and gives plain text for synopses", () => {
    expect(rtfToText(String.raw`{\rtf1\uc1 Caf\u233?\par 漢\u-28671?字}`)).toBe("Café\n\n漢送字");
  });
});

const doc = (body: string) => String.raw`{\rtf1\ansi\ansicpg1252\cocoartf2819{\fonttbl\f0\fnil Palatino;}{\colortbl;\red255\green255\blue255;}{\*\expandedcolortbl;;}` + body + "}";
const html = (body: string, opts?: Parameters<typeof rtfToHtml>[1]) => rtfToHtml(doc(body), opts).html;

describe("RTF to HTML", () => {
  it("keeps underline, strike, superscript and alignment", () => {
    expect(html(String.raw`\pard\qc Al \ul centro\ulnone , \strike via\strike0  e x\super 2\nosupersub .\
\pard\qr destra\
\pard\qj giusto\
\pard normale`)).toBe(
      '<p style="text-align: center">Al <u>centro</u>, <s>via</s> e x<sup>2</sup>.</p><p style="text-align: right">destra</p><p style="text-align: justify">giusto</p><p>normale</p>',
    );
    // \ulc is the underline colour, not underline.
    expect(html(String.raw`\pard a \ulc0 b`)).toBe("<p>a b</p>");
  });

  it("reads links and leaves document links as text", () => {
    const r = rtfToHtml(
      doc(String.raw`\pard Vedi {\field{\*\fldinst{HYPERLINK "https://example.org/?a=1&b=2"}}{\fldrslt il \i sito}} e {\field{\*\fldinst{HYPERLINK "scrivlnk://ABC-123"}}{\fldrslt la scena}}.`),
    );
    expect(r.html).toBe('<p>Vedi <a href="https://example.org/?a=1&amp;b=2">il </a><a href="https://example.org/?a=1&amp;b=2"><em>sito</em></a> e la scena.</p>');
    expect(r.stats.links).toBe(1);
    expect(r.stats.internalLinks).toBe(1);
  });

  it("anchors comments and linked footnotes of Scrivener", () => {
    const comments = {
      C1: { text: 'Troppo "lungo" & lento', color: "#fff3b0", footnote: false },
      F1: { text: "Archivio di Stato, 1923.", color: "#d9d9d9", footnote: true },
    };
    const r = rtfToHtml(
      doc(String.raw`\pard La {\field{\*\fldinst{HYPERLINK "scrivcmt://C1"}}{\fldrslt bora soffiava}} sul {\field{\*\fldinst{HYPERLINK "scrivcmt://F1"}}{\fldrslt molo.}}`),
      { comments },
    );
    expect(r.html).toBe(
      '<p>La <span data-comment="C1" data-comment-text="Troppo &quot;lungo&quot; &amp; lento" data-color="#fff3b0">bora soffiava</span> sul molo.<sup data-note="Archivio di Stato, 1923."></sup></p>',
    );
    expect(r.stats).toMatchObject({ comments: 1, footnotes: 1 });
  });

  it("turns Scrivener's inline footnotes and annotations into notes and annotated text", () => {
    const r = rtfToHtml(
      doc(String.raw`\pard Il faro era spento.
\f1 \{\\Scrv_fn=
\f0  Lo dice il \i giornale\i0  del 1923.
\f1 \\end_Scrv_fn\}
\f0  Poi \{\\Scrv_annot \\color=\{\\R=1\\G=0\\B=0\} \\text=controllare \b la data\b0 \\end_Scrv_annot\} qui.`),
    );
    expect(r.html).toBe(
      '<p>Il faro era spento.<sup data-note="Lo dice il giornale del 1923."></sup> Poi <span data-annotation="" data-color="#ff0000">controllare </span><span data-annotation="" data-color="#ff0000"><strong>la data</strong></span> qui.</p>',
    );
    expect(r.stats).toMatchObject({ footnotes: 1, annotations: 1 });
  });

  it("reads PNG and JPEG pictures and leaves out the rest", () => {
    const png = "89504e470d0a1a0a0000000d4948445200000001";
    const r = rtfToHtml(
      doc(String.raw`\pard\qc {\*\shppict{\pict {\*\nisusfilename shot}\picw1\pich1\picwgoal20\pichgoal20\pngblip ${png}}}{\nonshppict{\pict\wmetafile8 0102030405060708090a0b0c}}\
\pard {\pict\jpegblip ffd8ffe000104a46494600010100}\
\pard {\pict\wmetafile8 0102030405060708090a0b0c0d0e0f}x`),
    );
    const b64 = btoa(String.fromCharCode(...png.match(/../g)!.map((h) => parseInt(h, 16))));
    expect(r.html).toBe(`<p style="text-align: center"><img src="data:image/png;base64,${b64}"></p><p><img src="data:image/jpeg;base64,/9j/4AAQSkZJRgABAQA="></p><p>x</p>`);
    expect(r.stats).toMatchObject({ images: 2, unsupportedImages: 1 });
  });

  it("builds bulleted, ordered and nested lists from Cocoa list paragraphs", () => {
    expect(
      html(String.raw`\pard Prima:\
\pard\li720\fi-720\ls1\ilvl0{\listtext	\uc0\u8226 	}uno\
{\listtext	\uc0\u8226 	}due\
\pard\ls1\ilvl1{\listtext	\uc0\u9702 	}sotto\
\pard\ls1\ilvl0{\listtext	\uc0\u8226 	}tre\
\pard\ls2\ilvl0{\listtext	a)	}alfa\
{\listtext	b)	}beta\
\pard\ls3\ilvl0{\listtext	1.	}primo\
\pard Fine.`),
    ).toBe(
      "<p>Prima:</p><ul><li><p>uno</p></li><li><p>due</p>" +
        '<ul data-marker="circle"><li><p>sotto</p></li></ul></li><li><p>tre</p></li></ul>' +
        '<ol type="a" data-suffix=")"><li><p>alfa</p></li><li><p>beta</p></li></ol>' +
        "<ol><li><p>primo</p></li></ol><p>Fine.</p>",
    );
  });

  it("reads Scrivener's style markers as headings and block quotes, and tables as tables", () => {
    const styleNames = ["Heading 1", "Block Quote", "Heading 2"];
    expect(
      html(
        String.raw`\pard <$Scr_H::1><$Scr_Ps::0>\b Capitolo\b0 \
<!$Scr_H::1><!$Scr_Ps::0>Testo.\
<$Scr_Ps::2>Parte\
<!$Scr_Ps::2><$Scr_Ps::1>Citazione uno\
seconda riga\
<!$Scr_Ps::1>Dopo.\
\itap1\trowd \cellx8640\pard\intbl\itap1 Nota:\cell \lastrow\row
\pard <$Scr_H::2>Sotto\
<!$Scr_H::2>`,
        { styleNames },
      ),
    ).toBe(
      "<h2><strong>Capitolo</strong></h2><p>Testo.</p><h3>Parte</h3><blockquote><p>Citazione uno</p><p>seconda riga</p></blockquote><p>Dopo.</p>" +
        "<table><tbody><tr><td><p>Nota:</p></td></tr></tbody></table><h3>Sotto</h3>",
    );
  });

  it("gives the same plain text as the paragraph reader", () => {
    const r = rtfToHtml(cocoa);
    expect(r.text).toBe(rtfToText(cocoa));
    expect(r.html).toBe(
      "<p>La bora soffiava sul molo, e Caterina disse: «Non è ancora l’ora».</p><p><em>Il faro</em> era spento — da tre notti.</p><p></p><p>Bruno <strong>non</strong> guardò il mare.</p>",
    );
  });

  it("keeps Word's footnotes and line breaks", () => {
    const rtf = String.raw`{\rtf1\ansi{\info{\title T}}Una frase{\super\chftn}{\footnote\pard\plain{\super\chftn} Fonte: Archivio.}\par Seconda\line riga\par}`;
    expect(rtfToHtml(rtf).html).toBe('<p>Una frase<sup data-note="Fonte: Archivio."></sup></p><p>Seconda<br>riga</p>');
  });
});
