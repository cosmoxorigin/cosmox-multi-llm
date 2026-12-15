from PIL import Image,ImageDraw,ImageFont,ImageFilter
from math import pi,cos,sin
from pathlib import Path
k=3
for w,h,name,cx,cy,r in [(600,132,'header',510,66,52),(180,380,'side',90,190,72),(472,300,'splash',236,85,50)]:
 size=(w*k,h*k)
 im=Image.new("RGB",size,"#f4f2ef")
 for x,y,a,b,col in [(w*.32,0,w*.48,h*.72,"#ffffff"),(0,h,h*.8,h*.56,"#dfdcd6"),(w,h*.87,h*.78,h*.48,"#f3daca"),(cx,cy,r*1.2,r*1.1,"#d4cec6")]:
  layer=Image.new('RGBA',size,col); layer.putalpha(0)
  ImageDraw.Draw(layer).ellipse(((x-a)*k,(y-b)*k,(x+a)*k,(y+b)*k),fill=col)
  layer=layer.filter(ImageFilter.GaussianBlur(k*h*.18))
  im.paste(layer,mask=layer.getchannel('A'))
 def oval(a,b,t,dx=0,dy=0):
  return [((cx+dx+a*cos(u*pi/120)*cos(t)-b*sin(u*pi/120)*sin(t))*k,(cy+dy+a*cos(u*pi/120)*sin(t)+b*sin(u*pi/120)*cos(t))*k) for u in range(241)]
 shadow=Image.new('RGBA',size)
 ImageDraw.Draw(shadow).ellipse(((cx-r*.76)*k,(cy+r*.81)*k,(cx+r*.76)*k,(cy+r*1.08)*k),fill=(53,41,26,100))
 shadow=shadow.filter(ImageFilter.GaussianBlur(6*k))
 im.paste(shadow,mask=shadow.getchannel('A'))
 d=ImageDraw.Draw(im,'RGBA')
 for j in range(7):
  t=j*pi/7
  for off,dy,color,lw in [(0,2,(40,30,18,65),6),(0,0,(255,255,255,160),6),(-2,0,(100,88,70,110),1),(2,-.6,(255,255,255,245),1.2),(0,-1,(255,255,255,160),.7)]:
   d.line(oval(r+off,r*.47+off,t,0,dy),fill=color,width=int(k*lw),joint='curve')
 if name=='splash':
  d.rounded_rectangle((15*k,14*k,(w-15)*k,(h-14)*k),radius=24*k,fill=(255,255,255,35),outline=(255,255,255,210),width=4)
 if name=='header':
  def label(y,size,string,color,font='Medium.ttf'):
   d.text((35*k,y*k),string,font=ImageFont.truetype('C:/Windows/Fonts/'+('segoeui.ttf' if font=='Book.otf' else 'seguisb.ttf'),size*k),fill=color,anchor='lm')
  label(29,11,'WINDOWS   /   x64','#736e68')
  label(66,29,'Cosmox Multi LLM','#22211f')
  label(101,13,'Local AI gateway     /     Version '+Path('desktop/version.txt').read_text().strip(),'#524f49','Book.otf')
 im.resize((w*2,h*2),Image.Resampling.LANCZOS).save('desktop/'+name+'.bmp')
