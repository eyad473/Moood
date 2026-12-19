from PIL import Image, ImageDraw, ImageFont
EF="/usr/share/fonts/truetype/noto/NotoColorEmoji.ttf"
def emoji(ch, size):
    f=ImageFont.truetype(EF,109)
    im=Image.new("RGBA",(160,160),(0,0,0,0)); d=ImageDraw.Draw(im)
    d.text((80,80),ch,font=f,embedded_color=True,anchor="mm")
    return im.crop(im.getbbox()).resize((size,size),Image.LANCZOS)
def rr(d,box,r,fill): d.rounded_rectangle(box,r,fill=fill)
# 1) five senses illustration (square-ish)
W,H=1200,1000
im=Image.new("RGB",(W,H),"#FFF8EE"); d=ImageDraw.Draw(im)
cols=["#FF7A59","#3CB4A0","#FFC845","#7B8CDE","#F28DB2"]
ems=["👀","👂","👃","👅","✋"]
import math
for i,(e,col) in enumerate(zip(ems,cols)):
    a=-math.pi/2+i*2*math.pi/5; cx=600+390*math.cos(a); cy=500+360*math.sin(a)
    d.line((600,500,cx,cy),fill=col,width=10)
for i,(e,col) in enumerate(zip(ems,cols)):
    a=-math.pi/2+i*2*math.pi/5; cx=600+390*math.cos(a); cy=500+360*math.sin(a)
    d.ellipse((cx-115,cy-115,cx+115,cy+115),fill="white",outline=col,width=14)
    g=emoji(e,140); im.paste(g,(int(cx-70),int(cy-70)),g)
d.ellipse((400,300,800,700),fill="#1F3A5F",outline="#FFC845",width=12)
c=emoji("🧒",300); im.paste(c,(450,350),c)
im.save("senses.png")
# 2) video thumbnail 16:9
W,H=1280,720
v=Image.new("RGB",(W,H)); d=ImageDraw.Draw(v)
for y in range(H):
    t=y/H; d.line((0,y,W,y),fill=(int(31+(60-31)*t),int(58+(180-58)*t),int(95+(160-95)*t)))
for i,e in enumerate(ems):
    g=emoji(e,150); x=110+i*225; d.ellipse((x-25,500,x+175,700),fill=(255,255,255))
    v.paste(g,(x,525),g)
d.ellipse((520,140,760,380),fill="#FF0000")
d.polygon([(605,195),(605,325),(710,260)],fill="white")
v.save("video_thumb.png")
