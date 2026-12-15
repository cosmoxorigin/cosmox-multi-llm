from PIL import Image,ImageDraw
import math
def render(n):
 s=8*n
 im=Image.new("RGBA",(s,s))
 d=ImageDraw.Draw(im)
 d.rounded_rectangle((0,0,s-1,s-1),s*.23,fill="#252422")
 for i in range(6 if n<=24 else 12):
  a=i*math.pi/(6 if n<=24 else 12)
  points=[]
  for j in range(161):
   t=j*math.pi/80
   x=.406*math.cos(t)
   y=.18*math.sin(t)
   points.append((s*(.5+x*math.cos(a)-y*math.sin(a)),s*(.5+x*math.sin(a)+y*math.cos(a))))
  d.line(points,fill=(255-i*5,250-i*6,241-i*6),width=int(s*(.053 if n<=24 else .03)),joint="curve")
 d.ellipse((.437*s,.437*s,.563*s,.563*s),fill="white")
 return im.resize((n,n),Image.Resampling.LANCZOS)
sizes=[16,20,24,32,40,48,64,128,256]
render(256).save("desktop/Cosmox.ico",sizes=[(n,n) for n in sizes],append_images=[render(n) for n in sizes[:-1]])
