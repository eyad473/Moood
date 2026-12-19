from pptx import Presentation
from pptx.util import Emu, Pt, Inches
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.oxml.ns import qn
NAVY=RGBColor(0x1F,0x3A,0x5F); CORAL=RGBColor(0xFF,0x7A,0x59); SUN=RGBColor(0xFF,0xC8,0x45)
MINT=RGBColor(0x3C,0xB4,0xA0); CREAM=RGBColor(0xFF,0xF8,0xEE); WHITE=RGBColor(255,255,255)
INK=RGBColor(0x2B,0x2B,0x2B); GREY=RGBColor(0x6B,0x72,0x80)
FONT="Cairo"
VIDEO="https://www.youtube.com/watch?v=wvq7crzSICQ"
p=Presentation(); p.slide_width=Inches(13.333); p.slide_height=Inches(7.5)
BL=p.slide_layouts[6]
def bg(s,c):
    f=s.background.fill; f.solid(); f.fore_color.rgb=c
def box(s,x,y,w,h,c,shape=MSO_SHAPE.RECTANGLE,line=None):
    sh=s.shapes.add_shape(shape,Inches(x),Inches(y),Inches(w),Inches(h))
    sh.fill.solid(); sh.fill.fore_color.rgb=c
    if line: sh.line.color.rgb=line; sh.line.width=Pt(2)
    else: sh.line.fill.background()
    sh.shadow.inherit=False
    return sh
def txt(s,x,y,w,h,paras,anchor=MSO_ANCHOR.TOP,align=PP_ALIGN.RIGHT,shape=None):
    tb=shape or s.shapes.add_textbox(Inches(x),Inches(y),Inches(w),Inches(h))
    tf=tb.text_frame; tf.word_wrap=True; tf.vertical_anchor=anchor
    for m in ("margin_left","margin_right","margin_top","margin_bottom"): setattr(tf,m,Inches(0.08))
    for i,pa in enumerate(paras):
        if isinstance(pa,str): pa={"t":pa}
        para=tf.paragraphs[0] if i==0 else tf.add_paragraph()
        para.alignment=pa.get("align",align)
        pPr=para._p.get_or_add_pPr(); pPr.set("rtl","0" if pa.get("ltr") else "1")
        if pa.get("space"): para.space_before=Pt(pa["space"])
        para.line_spacing=pa.get("ls",1.1)
        runs=pa["t"] if isinstance(pa["t"],list) else [(pa["t"],{})]
        for t,o in runs:
            r=para.add_run(); r.text=t; f=r.font
            f.name=FONT; f.size=Pt(o.get("size",pa.get("size",18)))
            f.bold=o.get("bold",pa.get("bold",False)); f.color.rgb=o.get("color",pa.get("color",INK))
            rPr=r._r.get_or_add_rPr()
            for tag in ("a:latin","a:cs"):
                el=rPr.find(qn(tag))
                if el is None: el=rPr.makeelement(qn(tag),{}); rPr.append(el)
                el.set("typeface",FONT)
            if o.get("link"): r.hyperlink.address=o["link"]
    return tb
def header(s,title,num,accent):
    box(s,0,0,13.333,1.25,NAVY)
    box(s,0,1.25,13.333,0.08,accent)
    txt(s,0.6,0.15,11.2,1.0,[{"t":title,"size":32,"bold":True,"color":WHITE}],anchor=MSO_ANCHOR.MIDDLE)
    c=box(s,12.05,0.33,0.62,0.62,accent,MSO_SHAPE.OVAL)
    txt(s,0,0,0,0,[{"t":str(num),"size":18,"bold":True,"color":NAVY,"align":PP_ALIGN.CENTER}],anchor=MSO_ANCHOR.MIDDLE,shape=c)
    # move title left of badge
def footer(s):
    txt(s,0.5,7.05,12.3,0.35,[{"t":"تكنولوجيا التعليم في رياض الأطفال  |  النشاط الثاني  |  الطالبة: آيات ناصر عادل شاميه","size":11,"color":GREY,"align":PP_ALIGN.CENTER}])

# ---------- Slide 1: title ----------
s=p.slides.add_slide(BL); bg(s,CREAM)
box(s,0,0,5.2,7.5,NAVY)
s.shapes.add_picture("senses.png",Inches(0.35),Inches(1.55),width=Inches(4.5))
for i,c in enumerate([CORAL,MINT,SUN,RGBColor(0x7B,0x8C,0xDE),RGBColor(0xF2,0x8D,0xB2)]):
    box(s,5.2+i*1.6266,0,1.6266,0.18,c)
txt(s,5.7,0.8,7.1,0.5,[{"t":"عرض تقديمي تعليمي لمرحلة رياض الأطفال","size":16,"bold":True,"color":CORAL}])
txt(s,5.7,1.35,7.1,1.9,[{"t":"الحواس الخمس","size":60,"bold":True,"color":NAVY,"ls":1.0},
    {"t":"نافذة طفل الروضة لاكتشاف العالم من حوله","size":22,"color":MINT,"bold":True}])
box(s,10.6,3.55,2.2,0.07,SUN)
card=box(s,5.7,3.95,7.1,2.35,WHITE,MSO_SHAPE.ROUNDED_RECTANGLE,line=RGBColor(0xEE,0xE2,0xCF)); card.adjustments[0]=0.08
txt(s,5.95,4.05,6.6,2.2,[
 {"t":[("إعداد الطالبة: ",{"color":GREY,"size":18}),("آيات ناصر عادل شاميه",{"bold":True,"color":NAVY,"size":22})]},
 {"t":[("الرقم الجامعي: ",{"color":GREY,"size":18}),("2220251212",{"bold":True,"color":NAVY,"size":20})],"space":6},
 {"t":[("المقرر: ",{"color":GREY,"size":16}),("تكنولوجيا التعليم في رياض الأطفال (176)",{"bold":True,"color":INK,"size":16})],"space":6},
 {"t":[("جامعة الأقصى – غزة  •  ديسمبر 2026",{"color":GREY,"size":15})],"space":6},
],anchor=MSO_ANCHOR.MIDDLE)
txt(s,5.7,6.6,7.1,0.5,[{"t":"الوحدة الثانية: Google Drive • Google Docs • Google Slides","size":13,"color":GREY}])

# ---------- Slide 2: video ----------
s=p.slides.add_slide(BL); bg(s,CREAM); header(s,"فيديو تعليمي: «أنا إنسان لي إحساس»",2,CORAL)
pic=s.shapes.add_picture("video_thumb.png",Inches(0.6),Inches(1.75),width=Inches(6.4))
pic.click_action.hyperlink.address=VIDEO
lb=box(s,0.6,5.35,6.4,0.75,CORAL,MSO_SHAPE.ROUNDED_RECTANGLE)
lb.click_action.hyperlink.address=VIDEO
txt(s,0,0,0,0,[{"t":"▶  اضغطي هنا لمشاهدة الفيديو على YouTube","size":17,"bold":True,"color":WHITE,"align":PP_ALIGN.CENTER}],anchor=MSO_ANCHOR.MIDDLE,shape=lb)
txt(s,0.6,6.2,6.4,0.5,[{"t":[(VIDEO,{"size":12,"color":NAVY,"link":VIDEO})],"align":PP_ALIGN.CENTER}])
txt(s,7.4,1.6,5.4,0.6,[{"t":"ملاحظات حول الفيديو","size":24,"bold":True,"color":NAVY}])
box(s,11.3,2.2,1.5,0.06,CORAL)
notes=[("المحتوى: ","أنشودة تعليمية تعرّف الطفل بالحواس الخمس وأعضائها: العين، الأذن، الأنف، اللسان، الجلد."),
 ("الربط بالحياة: ","يقدّم أمثلة من حياة الطفل اليومية مثل شمّ الوردة وتذوّق الحلوى وسماع زقزقة العصفور."),
 ("الملاءمة العمرية: ","الإيقاع واللحن والرسوم الملونة تجذب انتباه طفل الروضة (4–6 سنوات) وتسهّل الحفظ."),
 ("اللغة: ","عربية مبسّطة وواضحة تُنمّي الحصيلة اللغوية للطفل."),
 ("التوظيف الصفي: ","يُعرض كمدخل تشويقي للدرس، ثم نشاط «صندوق الحواس» ليجرّب الأطفال كل حاسة بأنفسهم.")]
paras=[]
for i,(a,b) in enumerate(notes):
    paras.append({"t":[("● ",{"color":[CORAL,MINT,SUN,NAVY,CORAL][i],"size":16}),(a,{"bold":True,"color":NAVY,"size":16}),(b,{"size":15})],"space":9,"ls":1.15})
txt(s,7.4,2.35,5.4,4.5,paras)
footer(s)

# ---------- Slide 3: text + image ----------
s=p.slides.add_slide(BL); bg(s,CREAM); header(s,"كيف يتعرّف طفل الروضة على العالم؟",3,MINT)
frame=box(s,0.55,1.65,5.0,4.25,WHITE,MSO_SHAPE.ROUNDED_RECTANGLE,line=RGBColor(0xEE,0xE2,0xCF)); frame.adjustments[0]=0.06
s.shapes.add_picture("senses.png",Inches(0.75),Inches(1.8),width=Inches(4.6))
txt(s,0.55,5.95,5.0,0.4,[{"t":"شكل (1): الحواس الخمس وأعضاؤها لدى الطفل","size":12,"color":GREY,"align":PP_ALIGN.CENTER}])
txt(s,5.9,1.55,6.9,1.5,[{"t":"الحواس هي الأدوات التي يستقبل بها الطفل المعلومات من بيئته، فهي البوابة الأولى للتعلّم في مرحلة الطفولة المبكرة؛ إذ يتعلّم طفل الروضة بالتجربة المباشرة: يرى ويسمع ويشمّ ويتذوّق ويلمس.","size":16,"ls":1.2}])
rows=[("👀","البصر","العين","تمييز الألوان والأشكال",CORAL),
      ("👂","السمع","الأذن","سماع الأصوات والقصص",MINT),
      ("👃","الشم","الأنف","التعرّف على الروائح",SUN),
      ("👅","التذوق","اللسان","الحلو والمالح والحامض",RGBColor(0x7B,0x8C,0xDE)),
      ("✋","اللمس","الجلد","الناعم والخشن، الساخن والبارد",RGBColor(0xF2,0x8D,0xB2))]
y=3.1
for e,sense,organ,ex,c in rows:
    r=box(s,5.9,y,6.9,0.6,WHITE,MSO_SHAPE.ROUNDED_RECTANGLE); r.adjustments[0]=0.25
    box(s,12.62,y,0.18,0.6,c)
    txt(s,10.35,y,2.2,0.6,[{"t":[(sense+" ",{"bold":True,"color":NAVY,"size":17}),("– "+organ,{"color":GREY,"size":14})]}],anchor=MSO_ANCHOR.MIDDLE)
    txt(s,6.0,y,4.4,0.6,[{"t":ex,"size":15}],anchor=MSO_ANCHOR.MIDDLE)
    y+=0.66
tip=box(s,5.9,6.6,6.9,0.0001,CREAM)
txt(s,5.9,6.42,6.9,0.4,[{"t":[("💡 دور المعلمة: ",{"bold":True,"color":CORAL,"size":14}),("توفير خبرات حسية متنوعة وآمنة تدمج أكثر من حاسة في النشاط الواحد.",{"size":14})]}])
footer(s)

# ---------- Slide 4: references ----------
s=p.slides.add_slide(BL); bg(s,CREAM); header(s,"المراجع والمصادر الرقمية",4,SUN)
refs=[("فيديو","الحواس الخمس – أنا إنسان لي إحساس: أغنية تعليمية للأطفال. (د.ت.). [فيديو]. YouTube.",VIDEO,CORAL),
 ("نص","موقع موضوع. (د.ت.). شرح الحواس الخمسة للأطفال.","https://mawdoo3.com/"+__import__("urllib.parse").parse.quote("شرح_الحواس_الخمسة_للأطفال"),MINT),
 ("فيديو","PBS LearningMedia. (n.d.). Explore the 5 Senses [Video]. PBS.","https://www.pbs.org/video/explore-the-5-senses-npt3-yewxpq/",SUN),
 ("مورد","Twinkl. (n.d.). The Human Body & The Five Senses Animation.","https://www.twinkl.com/resource/the-human-body-amp-the-senses-animation-tg-t-sc",RGBColor(0x7B,0x8C,0xDE)),
 ("صورة","الشكل (1) والصورة المصغّرة للفيديو: تصميم الطالبة باستخدام رموز Noto Emoji المفتوحة المصدر من Google (رخصة Apache 2.0).","https://github.com/googlefonts/noto-emoji",RGBColor(0xF2,0x8D,0xB2))]
y=1.65
for kind,cite,url,c in refs:
    r=box(s,0.6,y,12.1,0.92,WHITE,MSO_SHAPE.ROUNDED_RECTANGLE); r.adjustments[0]=0.15
    tag=box(s,11.35,y+0.22,1.15,0.48,c,MSO_SHAPE.ROUNDED_RECTANGLE); tag.adjustments[0]=0.5
    txt(s,0,0,0,0,[{"t":kind,"size":14,"bold":True,"color":NAVY if c==SUN else WHITE,"align":PP_ALIGN.CENTER}],anchor=MSO_ANCHOR.MIDDLE,shape=tag)
    txt(s,0.8,y+0.02,10.4,0.9,[{"t":cite,"size":14,"bold":True,"color":INK,"ltr":cite.isascii() or cite[0].isascii(),"align":PP_ALIGN.LEFT if cite[0].isascii() else PP_ALIGN.RIGHT},{"t":[(("https://mawdoo3.com  ←  مقال: شرح الحواس الخمسة للأطفال" if "mawdoo3" in url else url),{"size":11,"color":NAVY,"link":url})],"align":PP_ALIGN.LEFT,"ltr":True}],anchor=MSO_ANCHOR.MIDDLE)
    y+=1.03
txt(s,0.6,6.72,12.1,0.25,[{"t":"تاريخ الاسترجاع لجميع المصادر: 19 ديسمبر 2026  •  روعي في اختيارها: الجودة، والملاءمة لعمر الطفل، والمصداقية.","size":12,"color":GREY,"align":PP_ALIGN.CENTER}])
footer(s)
p.save("الحواس_الخمس_آيات_شاميه.pptx")
