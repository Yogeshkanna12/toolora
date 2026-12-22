import io, random, os, sys
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import numpy as np
from docx import Document
from docx.shared import Pt, Inches, RGBColor, Cm
from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_TAB_ALIGNMENT, WD_TAB_LEADER, WD_BREAK
from docx.enum.section import WD_ORIENT, WD_SECTION
from docx.oxml.ns import qn
from docx.oxml import OxmlElement
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import A4, letter
from reportlab.platypus import BaseDocTemplate,PageTemplate,Frame,Paragraph,FrameBreak,NextPageTemplate,PageBreak,ListFlowable,ListItem,Spacer,Table
from reportlab.lib.styles import getSampleStyleSheet
from pypdf import PdfReader, PdfWriter
os.chdir(sys.argv[1]); random.seed(1); np.random.seed(1)
F=ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf',90)
def photo(w,h,label,q=90,orient=None,noise=10,name=None):
    y,x=np.mgrid[0:h,0:w]
    a=np.stack([120+100*np.sin(x/97)+20*np.cos(y/31),100+90*np.cos(y/83),140+80*np.sin((x+y)/120)],-1)+np.random.normal(0,noise,(h,w,3))
    im=Image.fromarray(np.clip(a,0,255).astype('uint8')); d=ImageDraw.Draw(im); d.rectangle([0,0,w//3,h//8],fill=(255,0,0)); d.text((30,h//8+20),label,font=F,fill='white')
    kw={}
    if orient==6:
        im=im.transpose(Image.ROTATE_90); e=Image.Exif(); e[0x112]=6; kw['exif']=e
    if name: im.save(name,quality=q,**kw)
    return im
photo(900,600,'LANDSCAPE',70,name='landscape.jpg'); photo(600,900,'PORTRAIT',70,name='portrait.jpg'); photo(600,900,'PHONE',70,orient=6,name='phone-rotated.jpg')
open('not-really.jpg','wb').write(b'this is not an image at all, just text'*10)
open('truncated.jpg','wb').write(open('landscape.jpg','rb').read()[:120])
LOREM="The committee reviewed the proposal in detail and agreed that the first phase should begin in spring. Costs were compared with the previous year, and a small reserve was set aside for unexpected repairs. Members asked for a written summary before the next meeting so that everyone could prepare questions in advance."
# ---- docx
d=Document(); st=d.styles['Normal']; st.font.name='Calibri'; st.font.size=Pt(11)
s=d.sections[0]; s.page_width=Cm(21); s.page_height=Cm(29.7); s.different_first_page_header_footer=True
s.first_page_header.paragraphs[0].text='FIRST PAGE HEADER'
s.header.paragraphs[0].text='Running header'
def field(p,code):
    for t,txt in (('begin',None),(None,code),('separate',None),('r','1'),('end',None)):
        r=p.add_run()
        if t in('begin','separate','end'):
            e=OxmlElement('w:fldChar'); e.set(qn('w:fldCharType'),t); r._r.append(e)
        elif t=='r': r.text=txt
        else:
            e=OxmlElement('w:instrText'); e.text=txt; r._r.append(e)
for f in (s.footer,s.first_page_footer):
    p=f.paragraphs[0]; p.alignment=WD_ALIGN_PARAGRAPH.CENTER; p.add_run('Page '); field(p,'PAGE'); p.add_run(' of '); field(p,'NUMPAGES')
d.add_heading('Quarterly Report',0); d.add_heading('Overview',1)
p=d.add_paragraph('This paragraph has '); p.add_run('bold').bold=True; p.add_run(', '); p.add_run('italic').italic=True; p.add_run(', '); p.add_run('underlined').underline=True
r=p.add_run(' and coloured'); r.font.color.rgb=RGBColor(0xC0,0x10,0x10); p.add_run(' text, plus x'); p.add_run('2').font.superscript=True; p.add_run(' and a smart “quote” – café naïve.')
p=d.add_paragraph(LOREM); p.alignment=WD_ALIGN_PARAGRAPH.JUSTIFY
for t in ('First bullet','Second bullet that is long enough to wrap onto another line because it keeps going with extra words until it really does wrap','Third bullet'): d.add_paragraph(t,style='List Bullet')
for t in ('Step one','Step two','Step three'): d.add_paragraph(t,style='List Number')
p=d.add_paragraph('Total'); p.paragraph_format.tab_stops.add_tab_stop(Cm(15),WD_TAB_ALIGNMENT.RIGHT,WD_TAB_LEADER.DOTS); p.add_run('\t1,250.00')
t=d.add_table(rows=1,cols=3); t.style='Table Grid'
for c,x in zip(t.rows[0].cells,('Region','Units','Revenue')): c.text=''; c.paragraphs[0].add_run(x).bold=True
for row in (('North','120','4,500'),('South','98','3,900'),('West','143','5,210')):
    for c,x in zip(t.add_row().cells,row): c.text=x
b=io.BytesIO(); photo(600,400,'PHOTO',75).save(b,'JPEG',quality=75); b.seek(0)
d.add_paragraph(); d.add_picture(b,width=Cm(7)); d.paragraphs[-1].alignment=WD_ALIGN_PARAGRAPH.CENTER
d.add_heading('Details',1)
for i in range(9): d.add_paragraph(f'{i+1}. '+LOREM)
d.add_paragraph('End of portrait part.')
s2=d.add_section(WD_SECTION.NEW_PAGE); s2.orientation=WD_ORIENT.LANDSCAPE; s2.page_width,s2.page_height=Cm(29.7),Cm(21); s2.different_first_page_header_footer=False
d.add_heading('Landscape appendix',1); d.add_paragraph('हिन्दी पाठ and Greek αβγ and Cyrillic Привет.')
d.save('report.docx')
open('fake.docx','wb').write(b'PK\x03\x04 nope'*50)
# ---- pdfs
c=canvas.Canvas('ten-pages.pdf',pagesize=A4)
for i in range(10):
    c.setFont('Helvetica',40); c.drawString(72,700,f'Page number {i+1}'); c.showPage()
c.save()
c=canvas.Canvas('letter-3.pdf',pagesize=letter)
for i in range(3):
    c.setFont('Times-Roman',30); c.drawString(72,600,f'Letter page {i+1}'); c.showPage()
c.save()
w=PdfWriter(); [w.add_page(p) for p in PdfReader('ten-pages.pdf').pages[:2]]; w.encrypt('secret'); w.write('protected.pdf')
raw=open('ten-pages.pdf','rb').read(); open('corrupt.pdf','wb').write(b'%PDF-1.4\n'+os.urandom(600)); open('empty.pdf','wb').close(); open('fake.pdf','wb').write(b'hello world')
# scan: image-only at 300dpi
im=Image.new('L',(1240,1754),245); dr=ImageDraw.Draw(im); f=ImageFont.truetype('/usr/share/fonts/truetype/liberation/LiberationSerif-Regular.ttf',34)
import textwrap
yy=120
for _ in range(6):
    for l in textwrap.wrap(LOREM,70): dr.text((110,yy),l,font=f,fill=30); yy+=42
    yy+=20
im.save('_scan.jpg',quality=92); c=canvas.Canvas('scan.pdf',pagesize=A4); c.drawImage('_scan.jpg',0,0,*A4); c.save(); os.remove('_scan.jpg')
# photo-heavy + png with alpha
photo(2400,1600,'BIG',93,name='_big.jpg',noise=6); photo(1000,700,'RAW',noise=2).save('_raw.png')
al=Image.new('RGBA',(400,400),(0,0,0,0)); ImageDraw.Draw(al).ellipse([20,20,380,380],fill=(20,160,80,180)); al.save('_a.png')
c=canvas.Canvas('photos.pdf',pagesize=A4); c.setTitle('Holiday album'); c.setFont('Helvetica',20); c.drawString(72,780,'Holiday album'); c.drawImage('_big.jpg',72,430,450,300); c.drawImage('_raw.png',72,100,400,280); c.drawImage('_a.png',300,200,150,150,mask='auto'); c.showPage(); c.drawString(72,780,'Second page'); c.save()
for x in('_big.jpg','_raw.png','_a.png'): os.remove(x)
# article: heading, 2 columns, table
ss=getSampleStyleSheet(); ss['Normal'].alignment=4; ss['Normal'].spaceAfter=8
doc=BaseDocTemplate('article.pdf',pagesize=A4); g=20; W=(doc.width-g)/2
doc.addPageTemplates([PageTemplate('a',[Frame(doc.leftMargin,doc.bottomMargin+doc.height-90,doc.width,90),Frame(doc.leftMargin,doc.bottomMargin,W,doc.height-90),Frame(doc.leftMargin+W+g,doc.bottomMargin,W,doc.height-90)]),PageTemplate('b',[Frame(doc.leftMargin,doc.bottomMargin,doc.width,doc.height)])])
P=lambda t,s='Normal':Paragraph(t,ss[s])
story=[P('A Study of Meetings','Title'),FrameBreak(),NextPageTemplate('b')]+[P(LOREM) for _ in range(12)]+[PageBreak(),P('Results','Heading1'),P('This section has <b>bold words</b> and <i>italic words</i> inside a normal paragraph that is long enough to wrap over more than one line of the page. '+LOREM),P('Sub section','Heading2')]
story+=[ListFlowable([ListItem(P('Alpha item')),ListItem(P('Beta item'))],bulletType='bullet',start='•'),Spacer(1,12),Table([['Name','Score','City'],['Ann','91','Paris'],['Bob','78','Lagos'],['Cy','85','Lima']],colWidths=[120,80,120]),Spacer(1,20),P(LOREM)]
doc.build(story)
# ---- images
def gps(name,w,h):
    im=photo(w,h,'GEO').transpose(Image.ROTATE_90)
    e=Image.Exif(); e[0x112]=6; e[0x10f]='SecretCam'; e.get_ifd(0x8825).update({1:'N',2:(1.0,17.0,0.0),3:'E',4:(103.0,51.0,0.0)})
    im.save(name,quality=95,exif=e)
gps('geotagged.jpg',900,1200)
photo(700,500,'PNG',noise=3).save('photo.png')
logo=Image.new('RGBA',(1600,800),(0,0,0,0)); d=ImageDraw.Draw(logo)
d.ellipse([80,80,720,720],fill=(123,57,252,255)); d.rounded_rectangle([800,200,1520,600],60,fill=(255,180,0,255)); d.rectangle([900,300,1400,500],fill=(20,20,20,128))
logo=logo.resize((800,400),Image.LANCZOS); logo.save('logo.png'); logo.save('logo.webp',lossless=True)
photo(800,600,'WEBP').save('photo.webp',quality=95)
frames=[Image.new('RGB',(60,60),c) for c in ('red','blue')]
frames[0].save('animated.webp',save_all=True,append_images=frames[1:],duration=200); frames[0].save('animated.png',save_all=True,append_images=frames[1:],duration=200)
Image.new('1',(30000,30000)).save('huge.png')
open('iphone.heic','wb').write(b'\0\0\0\x18ftypheic'+b'\0'*40)
Image.new('L',(300,200),90).save('grey.png')
# ---- AI tools. talk.webm, phone-video.mp4 and mute.mp4 are not rebuilt here: drawn scenes with a synthetic voice, made with Piper and ffmpeg.
import numpy as np
from PIL import ImageFilter
np.random.seed(5); W,H=640,480; y=np.linspace(0,1,H)[:,None]
sky=np.stack([120+90*y,165+50*y,215+10*y],-1).repeat(W,1); ground=np.stack([90+30*y,130+20*y,70+10*y],-1).repeat(W,1)
scene=np.where(np.arange(H)[:,None,None]>300,ground,sky); scene+=np.random.normal(0,2,scene.shape)
yy,xx=np.mgrid[:H,:W]; inside=np.hypot(xx-330,yy-260)<120; shade=np.clip(1.15-0.75*np.hypot(xx-290,yy-215)/150,0.25,1.1)[...,None]
ball=Image.fromarray(np.clip(np.array([215,50,40])*shade,0,255).astype('u1')); im=Image.fromarray(np.clip(scene,0,255).astype('u1'))
im.paste(ball,(0,0),Image.fromarray((inside*255).astype('u1')).filter(ImageFilter.GaussianBlur(0.8))); im.save('ball.jpg',quality=93)
open('broken.mp4','wb').write(open('mute.mp4','rb').read()[:40]+os.urandom(3000)); open('fake.mp4','wb').write(b'this is not a video at all, just text')
# astronaut.jpg: Eileen Collins, photographed by NASA. Public domain. From scikit-image's sample data.
