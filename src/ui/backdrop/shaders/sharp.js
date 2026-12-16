/* Sharp pass: stars, edges and detail at full resolution, sampling the soft layer. */
export default String.raw`
/* ---------- sharp layer: stars, edges and detail at full screen resolution ---------- */
uniform sampler2D G;
uniform vec4 FR;
uniform vec2 FS;
uniform sampler2D MT;
uniform float MO;
float SK(){return clamp(R.y/DP/820.,.35,1.4);}
vec2 guv(vec2 u){vec2 n=(u*R.y+.5*R)/R;n=clamp(n,.6/FR.zw,1.-.6/FR.zw);return (FR.xy+n*FR.zw)/FS;}
vec4 G2(vec2 u){vec4 t=texture2D(G,guv(u));return vec4(t.rgb*t.rgb*KS,t.a);}
vec3 starL(vec2 u,float sc,float dens,float seed,float big,float drift){
  vec2 q=(u+vec2(T*drift,0.))*SK()*sc+seed;vec2 id=floor(q);vec2 f=fract(q)-.5;
  float r=h2(id+seed);
  if(r>dens)return vec3(0.);
  vec2 d=f-(vec2(h2(id+1.7),h2(id+4.3))-.5)*.6;float l2=dot(d,d);
  float pd=sc*SK()/R.y,px=pd*DP;
  float b=pow(h2(id+9.1),5.)*big+.12;
  float tw=.7+.3*sin(T*(1.2+3.*h2(id+2.2))+r*60.);
  float w2=max(px*px*(.16+b*.3),pd*pd*.32); /* crisper points (16 Dec: tighter, sharper stars) */
  float core=exp(-l2/w2);
  float halo=b*px*px*.2/(l2+px*px*.5)*(1.-smoothstep(.015,.12,l2));
  float t=h2(id+5.5);
  vec3 col=t<.2?vec3(.66,.77,1.):(t<.33?vec3(1.,.82,.62):vec3(1.,.97,.93));
  return col*(core*(.6+b*1.15)+halo)*tw;
}
vec3 stars(vec2 u,float d){
  return starL(u+M*.003,120.,.16*d,0.,.4,.0012)*.85+starL(u+M*.006,60.,.2*d,11.,1.2,.0022)+starL(u+M*.01,26.,.24*d,23.,3.,.0035);
}
vec3 hero(vec2 u,float dens,float seed){
  float sc=5.;vec2 q=(u+M*.016+vec2(T*.004,0.))*SK()*sc+seed;vec2 id=floor(q);vec2 f=fract(q)-.5;
  if(h2(id+seed)>dens)return vec3(0.);
  vec2 d=f-(vec2(h2(id+3.1),h2(id+6.7))-.5)*.4;
  float pd=sc*SK()/R.y,px=pd*DP,l=length(d);
  float b=.5+h2(id+8.8);
  float tw=.8+.2*sin(T*2.+h2(id)*30.);
  float core=exp(-l*l/max(px*px*1.1,pd*pd*.7));
  float glow=px*px*2./(l*l+px*px*1.1);
  float sw=max(px*.3,pd*.5);
  float sp=exp(-abs(d.y)/sw)*max(0.,1.-abs(d.x)/.2)+exp(-abs(d.x)/sw)*max(0.,1.-abs(d.y)/.2);
  float fade=1.-smoothstep(.2,.48,l);
  vec3 col=h2(id+1.1)<.5?vec3(.78,.87,1.):vec3(1.,.92,.78);
  return col*b*(core*2.4+glow*.45+sp*.5)*fade*tw;
}
vec3 meteor(vec2 u,float per,float seed){
  float k=floor(T/per+seed),ph=fract(T/per+seed);
  if(ph>.09)return vec3(0.);
  float t=ph/.09;
  vec2 a=vec2(h2(vec2(k,1.))*1.2-.6,.18+h2(vec2(k,2.))*.25);
  vec2 dir=normalize(vec2(h2(vec2(k,3.))>.5?1.:-1.,-.55));
  vec2 head=a+dir*t*.5,tail=head-dir*.18*min(1.,t*3.);
  vec2 pa=u-tail,ba=head-tail;float hh=clamp(dot(pa,ba)/max(dot(ba,ba),1e-6),0.,1.);
  float d=length(pa-ba*hh),w=max(1.1*DP,1.)/R.y;
  return vec3(.85,.92,1.)*(exp(-d*d/(w*w))*1.6+exp(-d/(w*4.))*.15)*hh*hh*sin(t*PI);
}

/* ---------- little touches: rare, slow events, each shown by AMB ---------- */
/* ev(per,start) → vec2(seconds into the current event, event number) */
vec2 ev(float per,float st){float t=T-st;return vec2(mod(t,per),floor(t/per));}
float pxu(){return DP/R.y;} /* one CSS pixel in u */
float sdSeg(vec2 p,vec2 a,vec2 b){vec2 pa=p-a,ba=b-a;float h=clamp(dot(pa,ba)/dot(ba,ba),0.,1.);return length(pa-ba*h);}
/* Clear Sky: a plane, any heading within about 30 degrees of level, either way. z is its height:
 * high planes look small and slow with long-lasting thin trails, low ones bigger and quicker. */
vec3 plane1(vec2 u,vec3 col,vec2 e,float salt){
  float ph=e.x,k=e.y+salt*17.;
  float z=h2(vec2(k,1.));
  float dur=mix(16.,30.,z),tau=mix(4.,8.,z),sz=mix(1.5,.75,z);
  if(ph>dur+tau*2.5)return col;
  float ang=(h2(vec2(k,2.))-.5)*1.05,dir=h2(vec2(k,3.))>.5?1.:-1.;
  vec2 n=vec2(cos(ang)*dir,sin(ang)),nn=vec2(-n.y,n.x);
  vec2 C=vec2((h2(vec2(k,4.))-.5)*.7,.1+h2(vec2(k,5.))*.27);
  float W=.5*R.x/R.y+.1,L=2.*W/max(abs(n.x),.5)+.3;
  vec2 A=C-n*L*.5;
  float s=clamp(ph/dur,0.,1.),px=pxu();
  float along=dot(u-A,n)/L,perp=dot(u-A,nn);
  float age=ph-along*dur;
  if(along>=0.&&along<=s&&age>.15){
    float sp=px*sz*(1.1+age*.16),w=px*sz*(.5+age*.38);
    float a=(exp(-pow((perp-sp)/w,2.))+exp(-pow((perp+sp)/w,2.)))*.5;
    float brk=smoothstep(.25,.75,n3(vec3(along*L*55.,perp*400.,k+age*.05)));
    a*=exp(-age/tau)*smoothstep(.15,.9,age)*mix(1.,brk,clamp(age/8.,0.,1.));
    col=mix(col,vec3(1.),clamp(a*.75,0.,.8));
  }
  if(ph<dur){
    vec2 q=u-(A+n*L*s);float bx=dot(q,n),by=dot(q,nn);float p2=px*sz;
    float body=exp(-pow(bx/(p2*3.),2.)-pow(by/(p2*.9),2.)),wing=exp(-pow(bx/(p2*.7),2.)-pow(by/(p2*2.6),2.));
    col=mix(col,vec3(.45,.5,.58),clamp((body+wing*.7)*.75,0.,.8));
    col+=vec3(1.,.97,.9)*exp(-dot(q,q)/(p2*p2*1.2))*.35*(.75+.25*sin(T*1.7));
  }
  return col;
}
/* two loose schedules, a few minutes apart, so once in a while two planes are up at once */
vec3 planeSky(vec2 u,vec3 col){return plane1(u,plane1(u,col,ev(170.,40.),0.),ev(290.,150.),1.);}
/* Clear Sky: one to three birds come in from a side, curve across the upper corner and out over the top */
vec3 birds(vec2 u,vec3 col){
  vec2 e=ev(230.,95.);float ph=e.x,k=e.y,dur=10.;
  if(ph>dur+1.)return col;
  float side=h2(vec2(k,21.))>.5?1.:-1.,W=.5*R.x/R.y;
  vec2 P0=vec2(side*(W+.05),.02+h2(vec2(k,22.))*.18);
  vec2 P1=vec2(side*(W-.35-h2(vec2(k,23.))*.35),.26+h2(vec2(k,24.))*.12);
  vec2 P2=vec2(side*(W-.15-h2(vec2(k,25.))*.5),.58);
  float px=pxu(),cnt=1.+floor(h2(vec2(k,26.))*2.99);
  for(int i=0;i<3;i++){
    float fi=float(i);if(fi>=cnt)break;
    float s=(ph-fi*.4)/dur;if(s<0.||s>1.)continue;
    vec2 pos=mix(mix(P0,P1,s),mix(P1,P2,s),s)+vec2(side*.03*fi,-.02*fi+.006*sin(T*1.3+fi*2.));
    vec2 vel=normalize(2.*(1.-s)*(P1-P0)+2.*s*(P2-P1));
    vec2 q=rot(-vel.y*vel.x*.5)*(u-pos);
    float sz=px*mix(5.,7.5,h2(vec2(k,fi+30.)));
    float glide=smoothstep(-.2,.4,sin(T*.8+fi*2.1+k));
    float f=mix(sin(T*10.+fi*1.9),.3,glide);
    float d=1e3;
    for(int w=0;w<2;w++){float sg=w==0?1.:-1.;
      vec2 el=vec2(sg*.45*sz,(.1+f*.32)*sz),tip=vec2(sg*sz,(f*.75-.08)*sz);
      d=min(d,min(sdSeg(q,vec2(0.),el),sdSeg(q,el,tip)));}
    float a=1.-smoothstep(px*.35,px*1.1,d);
    col=mix(col,vec3(.24,.28,.36),a*.7*smoothstep(0.,.05,s)*(1.-smoothstep(.93,1.,s)));
  }
  return col;
}
/* Geminids (13 and 14 December): extra shooting stars, all running out from one point of the sky */
vec3 meteorR(vec2 u,float per,float seed,vec2 rad){
  float k=floor(T/per+seed),ph=fract(T/per+seed);
  float len=.07;if(ph>len)return vec3(0.);
  float t=ph/len;
  float ang=PI*(.85+h2(vec2(k,7.))*.75);vec2 dir=vec2(cos(ang),sin(ang));
  vec2 a=rad+dir*(.08+h2(vec2(k,8.))*.35);
  float L=.12+h2(vec2(k,9.))*.16;
  vec2 head=a+dir*t*L*1.6,tail=head-dir*L*min(1.,t*2.5);
  vec2 pa=u-tail,ba=head-tail;float hh=clamp(dot(pa,ba)/max(dot(ba,ba),1e-6),0.,1.);
  float d=length(pa-ba*hh),w=max(1.1*DP,1.)/R.y;
  vec3 tint=h2(vec2(k,10.))<.3?vec3(1.,.9,.6):(h2(vec2(k,10.))<.5?vec3(.7,1.,.85):vec3(.85,.92,1.));
  float br=.6+.8*h2(vec2(k,11.));
  return tint*br*(exp(-d*d/(w*w))*1.6+exp(-d/(w*4.))*.15)*hh*hh*sin(t*PI);
}
vec3 geminids(vec2 u){
  vec2 rad=vec2(.5*R.x/R.y-.25,.36);
  return meteorR(u,5.3,.1,rad)+meteorR(u,6.7,.55,rad)+meteorR(u,8.9,.8,rad)+meteorR(u,4.1,.33,rad)*.7;
}
/* Christmas Eve: a moon, and now and then a sleigh crosses it (a silhouette, with a few gold sparkles behind) */
float sdBoxR(vec2 p,vec2 b,float r){vec2 q=abs(p)-b+r;return length(max(q,0.))+min(max(q.x,q.y),0.)-r;}
float sleighD(vec2 p){ /* p in CSS px, x forward, y up */
  float d=sdBoxR(p-vec2(0.,4.),vec2(9.,3.6),2.);
  d=min(d,sdBoxR(p-vec2(-7.5,8.5),vec2(2.,4.),1.));
  d=min(d,length(p-vec2(-2.5,10.5))-3.6);
  d=min(d,length(p-vec2(-1.5,15.))-2.);
  d=min(d,length(p-vec2(-7.,11.5))-3.2);
  d=min(d,sdSeg(p,vec2(-10.,-1.5),vec2(9.,-1.5))-.7);
  d=min(d,abs(length(p-vec2(9.,.5))-2.)-.6+max(0.,-(p.x-9.))*9.);
  d=min(d,sdSeg(p,vec2(8.,4.),vec2(20.,6.))-.35);
  for(int j=0;j<4;j++){
    float fj=float(j),x0=24.+fj*14.,g=sin(T*8.+fj*1.3),bo=sin(T*8.+fj*1.3+1.)*.8;
    vec2 q=p-vec2(0.,bo);
    d=min(d,sdBoxR(q-vec2(x0,6.),vec2(4.8,2.2),2.));
    d=min(d,sdSeg(q,vec2(x0+3.5,7.),vec2(x0+6.5,10.5))-1.);
    d=min(d,length(q-vec2(x0+7.6,11.))-1.5);
    d=min(d,sdSeg(q,vec2(x0+7.,12.),vec2(x0+5.5,15.5))-.35);
    d=min(d,sdSeg(q,vec2(x0+6.2,14.),vec2(x0+4.,15.))-.3);
    d=min(d,sdSeg(q,vec2(x0+3.,4.5),vec2(x0+3.+g*2.5,.2))-.55);
    d=min(d,sdSeg(q,vec2(x0-3.,4.5),vec2(x0-3.-g*2.5,.2))-.55);
    if(j<3)d=min(d,sdSeg(q,vec2(x0+5.,7.),vec2(x0+10.,6.5))-.3);
  }
  return d;
}
vec3 xmasEve(vec2 u,vec3 col){
  vec2 mc=vec2(.5*R.x/R.y-.3,.3);float mr=.045,px=pxu();
  float md=length(u-mc);
  float disc=1.-smoothstep(mr-px,mr+px,md);
  vec2 q=(u-mc)/mr;float z=sqrt(max(0.,1.-dot(q,q)));
  vec3 m=vec3(.88+.12*fbm4(vec3((u-mc)*30.,3.)));
  if(MO>.5){m=texture2D(MT,vec2(.5+atan(q.x,z)/(2.*PI),.5-asin(clamp(q.y,-1.,1.))/PI)).rgb;m=m*m*2.2;}
  m*=.6+.4*sqrt(z);
  col+=vec3(.9,.92,1.)*exp(-max(md-mr,0.)*18.)*.35;
  col=mix(col,vec3(2.6,2.5,2.25)*m,disc);
  vec2 e=ev(1500.,40.);float ph=e.x,dur=11.;
  if(ph<dur+3.){
    float s=ph/dur;
    vec2 a=vec2(-.5*R.x/R.y-.15,mc.y-.14),b=vec2(.5*R.x/R.y+.15,mc.y+.1);
    vec2 pos=mix(a,b,s)+vec2(0.,sin(s*PI)*.02);
    float tilt=.17;
    if(s<1.08){
      vec2 p=rot(tilt)*(u-pos)/px;
      float d=sleighD(p);
      col=mix(col,vec3(.04,.05,.1),(1.-smoothstep(-.5,.7,d))*mix(.35,1.,disc)*AMB);
    }
    for(int i=1;i<14;i++){
      float fi=float(i),si=s-fi*.012;if(si<0.)break;
      vec2 sp=mix(a,b,si)+vec2(0.,sin(si*PI)*.02)+(vec2(h2(vec2(fi,1.)),h2(vec2(fi,2.)))-.5)*.012-rot(-tilt)*vec2(12.,2.)*px;
      float tw=.5+.5*sin(T*12.+fi*2.);
      col+=vec3(1.,.85,.5)*exp(-dot(u-sp,u-sp)/(px*px*1.8))*(1.-fi/14.)*tw*.9*AMB;
    }
  }
  return col;
}
/* Christmas Day: a gentle snowfall */
vec3 snowfall(vec2 u,vec3 col,bool light){
  for(int l=0;l<3;l++){
    float fl=float(l),sc=mix(9.,22.,fl/2.);
    vec2 q=u*sc;q.y+=T*mix(.9,.5,fl/2.)*sc*.06;q.x+=sin(q.y*.35+fl*3.)*.35+T*.04*sc*.06;
    vec2 id=floor(q),f=fract(q)-.5;
    if(h2(id+fl*7.)>.28)continue;
    vec2 o=(vec2(h2(id+1.3),h2(id+2.9))-.5)*.6;
    float r=mix(.09,.05,fl/2.)*(.6+.5*h2(id+5.));
    float a=1.-smoothstep(r*.35,r,length(f-o));
    col=mix(col,light?vec3(1.):vec3(.92,.95,1.),a*mix(.9,.55,fl/2.));
    if(light)col-=vec3(.06,.05,.02)*a*.25;
  }
  return col;
}
/* Midnight Glass: a warm light passing outside, seen through the fluted glass */
vec3 passLight(vec2 p){
  vec2 e=ev(40.,23.);float ph=e.x,k=e.y,dur=9.;
  if(ph>dur)return vec3(0.);
  float dir=h2(vec2(k,4.))>.5?1.:-1.,W=.5*R.x/R.y+.3;
  float x=mix(-W,W,ph/dur)*dir,y=-.18+h2(vec2(k,5.))*.12;
  vec2 a=p-vec2(x,y),b=p-vec2(x-dir*.12,y-.01);
  float env=sin(PI*ph/dur);
  return (vec3(1.,.78,.5)*exp(-dot(a,a)/.012)*.9+vec3(1.,.6,.35)*exp(-dot(b,b)/.02)*.35)*env;
}
/* Ivory Gold: a slow sheen across the satin, a few gold glints as it passes */
vec3 sheen(vec2 u,vec3 col){
  vec2 e=ev(36.,23.);float ph=e.x,dur=7.;
  if(ph>dur)return col;
  float W=.5*R.x/R.y+.4;float pos=mix(-W,W,ph/dur);
  vec2 dir=normalize(vec2(1.,.55));float x=dot(u,dir)-pos;
  float band=exp(-x*x/.012)*sin(PI*ph/dur);
  float silk=.7+.3*n3(vec3(u*vec2(3.,9.),2.));
  col+=vec3(1.,.92,.74)*band*.16*silk;
  float g=dot(starL(u,40.,.12,9.,2.,0.),vec3(.33));
  col=mix(col,vec3(1.,.82,.45),clamp(g*band*2.2,0.,.9));
  return col;
}
/* Fresh Paper: a drop of watercolour blooms, spreads with a ragged edge, then dries away */
vec3 bloom(vec2 u,vec3 col){
  vec2 e=ev(45.,23.);float ph=e.x,k=e.y,dur=16.;
  if(ph>dur)return col;
  vec2 c=vec2((h2(vec2(k,6.))>.5?1.:-1.)*(.32+h2(vec2(k,7.))*.25),-.05+h2(vec2(k,8.))*.3);
  float grow=1.-exp(-ph/2.2);float r=.06+.09*grow;
  vec2 q=u-c;float ang=atan(q.y,q.x);
  float edge=r*(1.+.22*(n3(vec3(cos(ang)*2.,sin(ang)*2.,k))-.5)*2.+.08*sin(ang*7.+k));
  float l=length(q);
  float inside=1.-smoothstep(edge*.92,edge,l);
  float rim=exp(-pow((l-edge*.95)/(edge*.06),2.));
  float fade=smoothstep(0.,.6,ph)*(1.-smoothstep(dur*.45,dur,ph));
  float pig=.6+.4*n3(vec3(u*14.,k));
  vec3 tint=h2(vec2(k,9.))<.5?vec3(.55,.68,.92):vec3(.95,.66,.55);
  col=mix(col,col*tint,clamp((inside*.16*pig+rim*.1)*fade,0.,.3));
  return col;
}
/* nebular */
vec3 nebC(vec2 u){
  vec4 g=G2(u);
  return g.rgb+stars(u,1.)*g.a+hero(u,.16,1.)*mix(.35,1.,g.a)+meteor(u,14.,.3)*g.a+geminids(u)*g.a*MM.x*AMB;
}
/* aurora */
float ridgeH(float x){return -.13+.1*(fbm4(vec3(x*1.3,0.,1.))-.45)+.07*ridge(vec3(x*3.2,2.,0.));}
vec3 aurC(vec2 u){
  float lake=-.22,px=1./R.y;
  float refl=step(u.y,lake),dy=max(lake-u.y,0.);
  float rip=(.0025*sin(u.y*320.+T*1.2)*smoothstep(0.,.04,dy)+.001*sin(u.y*950.-T*2.))*refl;
  vec2 p=mix(u,vec2(u.x+rip,lake+dy),refl);
  float hz=ridgeH(p.x);
  vec4 g=G2(p);
  vec3 sky=g.rgb+(stars(p,1.)*mix(1.,.45,refl)+(hero(p,.06,21.)+meteor(p,12.,.2)+geminids(p)*MM.x*AMB)*(1.-refl))*g.a;
  vec3 la=G2(vec2(p.x,hz+.07)).rgb;
  float dep=hz-p.y;
  float tex=fbm4(vec3(p*vec2(30.,60.),3.));
  vec3 mtn=vec3(.006,.008,.016)+la*(.22*exp(-max(dep,0.)*70.)+.035)*(.55+.45*tex);
  vec3 col=mix(mtn,sky,smoothstep(hz-px,hz+px,p.y));
  vec3 rc=col*.55*exp(-dy*2.5)+vec3(.4,.7,1.)*exp(-dy*R.y/DP*.6)*.06;
  return mix(col,rc,refl);
}
/* ivory gold */
vec3 ivoC(vec2 u){
  vec3 col=G2(u).rgb;
  float g=dot(starL(u,34.,.07,5.,1.5,0.),vec3(.33));
  col=mix(col,vec3(.8,.58,.2),clamp(g*.9,0.,.9));
  return mix(col,sheen(u,col),AMB);
}
/* midnight glass */
vec3 glowF(vec2 p,float t){
  vec3 c=vec3(0.);
  vec2 a=p-vec2(-.5+.18*sin(t*.06),.12+.1*cos(t*.05));c+=vec3(.2,.23,.42)*exp(-dot(a,a)/.16);
  vec2 b=p-vec2(.48+.14*cos(t*.045),.02+.1*sin(t*.055));c+=vec3(.12,.27,.3)*exp(-dot(b,b)/.14);
  vec2 e=p-vec2(.08+.2*sin(t*.035+2.),-.34+.06*cos(t*.05));c+=vec3(.3,.18,.27)*exp(-dot(e,e)/.12);
  vec2 f=p-vec2(.06*sin(t*.03),.18+.04*sin(t*.04));c+=vec3(.46,.39,.28)*exp(-dot(f,f)/.05)*.6;
  return c;
}
vec3 midC(vec2 u){
  float t=T*(.6+E*.8);
  float fw=.05,fx=fract(u.x/fw)-.5;
  vec2 rp=vec2(u.x-fx*fw*.7,u.y);vec3 g=(glowF(rp,t)+passLight(rp)*AMB)*(1.+TK*.12*sin(T*6.));
  vec3 col=vec3(.012,.014,.024)+mix(vec3(.04,.045,.06),vec3(.008,.01,.02),clamp(u.y+.5,0.,1.))*.6;
  col+=g*.8*(.9+.1*cos(fx*PI));
  float ed=(.5-abs(fx))*fw*R.y/DP;
  col+=vec3(.8,.82,.9)*exp(-ed/1.)*.035*(.4+length(g));
  float l=dot(col,vec3(.3,.59,.11));col=mix(vec3(l),col,.8);
  col+=(h2(floor(u*R.y)+fract(T))-.5)*.006;
  return col;
}
/* graphite */
vec3 graC(vec2 u,vec2 oc,float orR){
  float cp=R.y/DP;
  vec3 base=vec3(.03,.031,.035)+vec3(.05,.048,.045)*exp(-length((u-oc)*vec2(.7,1.))*1.6);
  float b1=n3(vec3(u.x*2.,u.y*cp*.9,1.)),b2=n3(vec3(u.x*12.,u.y*cp*.35,5.));
  float br=.85+.12*b1+.08*b2;
  float sx=sin(T*.05*(1.+E))*.9;
  float sheen=exp(-pow((u.x-sx)/.35,2.))*(.6+.4*b1);
  vec3 col=base*br+vec3(.24,.22,.18)*sheen*.22*br;
  float dy=abs(u.y-oc.y)*cp;
  float fade=exp(-pow(u.x-oc.x,2.)/.3)*smoothstep(orR*1.6,orR*2.2,abs(u.x-oc.x));
  col+=vec3(1.,.8,.45)*(exp(-dy*dy/.5)*.75+exp(-dy/12.)*.05)*fade*(.75+.25*sin(T*.4));
  float gx=oc.x+sin(T*.3)*.7;
  col+=vec3(1.,.9,.7)*exp(-pow((u.x-gx)/.04,2.))*exp(-dy*dy/2.)*fade*1.2;
  return col;
}
/* compromised: deep red smoke churning slowly upwards, veins that pulse with a slow double heartbeat from the O,
   a dim band that crawls down the screen and fine scanlines. Never a flash: everything rises and falls over a second or more. */
float beat(){float ph=fract(T/4.8);return exp(-ph*8.)*smoothstep(0.,.03,ph)+.55*exp(-max(ph-.2,0.)*8.)*smoothstep(.2,.23,ph);}
vec3 comC(vec2 u,vec2 oc,float orR,vec2 fc){
  float t=T*(.04+.03*E),hb=beat(),d=length(u-oc);
  float sm=fbm4(vec3(u*1.5+vec2(0.,-T*.018),t));
  float sm2=fbm4(vec3(rot(.4)*u*3.+vec2(T*.008,-T*.03),t*1.6+4.));
  float vn=ridge(vec3(u*2.2+vec2(0.,-T*.006),T*.012+7.));
  vec3 col=vec3(.010,.003,.004);
  col+=vec3(.20,.018,.016)*pow(sm,2.4)*1.3;
  col+=vec3(.34,.03,.02)*pow(sm*sm2,2.6)*1.4;
  col+=vec3(.85,.07,.04)*pow(vn,7.)*(.10+.22*hb)*smoothstep(orR*.95,orR*2.2,d);
  col+=vec3(.45,.025,.02)*exp(-max(d-orR,0.)*2.6)*(.08+.2*hb);
  float sy=.75-fract(T*.04)*1.5;col+=vec3(.16,.012,.01)*exp(-pow((u.y-sy)*24.,2.))*(.6+.4*sm);
  col*=.9+.1*sin(fc.y/DP*2.1);
  col+=vec3(.6,.05,.03)*step(.9975,h2(floor(fc/DP/2.)+floor(T*3.)))*.08*sm; // a few dead pixels flickering in the smoke
  return col;
}
/* clear sky */
vec3 skyC(vec2 u){
  vec3 col=G2(u).rgb;
  float sd=length(u-vec2(-.5*R.x/R.y+.2,.38));
  col+=vec3(1.,.97,.9)*exp(-sd*40.)*.25;
  return mix(col,birds(u,planeSky(u,col)),AMB);
}
/* fresh paper: fine fibre grain */
vec3 papC(vec2 u){
  vec3 col=G2(u).rgb;
  vec2 f=gl_FragCoord.xy/DP;
  float g=n3(vec3(f.x*.9,f.y*.22,1.))*.6+n3(vec3(f.x*.25,f.y*.9,5.))*.4;
  col*=1.-(g-.5)*.035;
  col+=(h2(floor(gl_FragCoord.xy))-.5)*.01;
  return mix(col,bloom(u,col),AMB);
}
void main(){
  vec2 fc=gl_FragCoord.xy-OFF;
  vec2 u=(fc-.5*R)/R.y;
  vec2 oc=(ORB.xy-.5*R)/R.y;float orR=ORB.z/R.y;
  // inside the O. IN: 0 shadow, 1 clear, 2 glow, 3 lens (the backdrop a little magnified), 4 shadow that deepens while Orion works
  float ins=1.-smoothstep(orR*.9,orR*1.01,length(u-oc));
  float lens=IN>2.5&&IN<3.5?1.:0.;
  vec2 u0=u;u=mix(u,oc+(u-oc)*.72,ins*lens);
  vec3 col;
  if(TH==0)col=nebC(u);
  else if(TH==1)col=aurC(u);
  else if(TH==3)col=ivoC(u);
  else if(TH==4)col=midC(u);
  else if(TH==5)col=graC(u,oc,orR);
  else if(TH==6)col=skyC(u);
  else if(TH==9)col=comC(u,oc,orR,fc);
  else col=papC(u);
  if(MM.y>.5&&!(LTH()))col=xmasEve(u,col);
  if(MM.z>.5)col=mix(col,snowfall(u,col,LTH()),AMB);
  col*=1.+BR*(LTH()?.035:.1); // breathes with the voice
  float od=length(u-oc);
  float gl=exp(-max(od-orR,0.)*8.)*smoothstep(orR*.85,orR*1.02,od);
  vec2 vv=fc/R-.5;
  if(LTH()){
    bool warm=TH==3;
    float dkL=IN<.5?.95:IN>3.5?mix(.98,.93,clamp(E*1.4,0.,1.)):1.;
    col*=mix(dkL,1.,smoothstep(orR*.9,orR*1.02,od));
    col=mix(col,SC,(IN>1.5&&IN<2.5?.1:0.)*(1.-smoothstep(orR*.1,orR,od)));
    col=mix(col,SC*.95,.1*(.35+E)*gl);
    float vg=pow(length(vv)*1.25,2.2);col=mix(col,col*(warm?vec3(.78,.7,.58):vec3(.86,.9,.96)),clamp(vg*(warm?.75:TH==8?.3:.45),0.,.6));
    col=mix(col,vec3(dot(col,vec3(.33)))*.8,SL*.45);
  }else{
    float dk=IN<.5?.5:IN<2.5?1.:IN<3.5?.9:mix(.88,.5,clamp(E*1.4,0.,1.));
    col*=mix(dk,1.,smoothstep(orR*.9,orR*1.02,od));
    col+=SC*(IN>1.5&&IN<2.5?.3+.12*E:0.)*pow(1.-smoothstep(0.,orR*1.02,od),.7);
    col+=vec3(.12)*lens*smoothstep(-.2,.9,(u0.y-oc.y)/orR)*smoothstep(orR*.6,orR*.97,od)*ins; // light on the glass
    col+=SC*.1*(.35+E)*gl;
    float lum=dot(col,vec3(.3,.59,.11));
    col=mix(col,vec3(lum)*vec3(.7,.8,1.),SL*.6);col*=1.-SL*.5;
    col*=1.-.4*pow(length(vv)*1.25,2.2);
    col=1.-exp(-col*1.35);
    col=pow(col,vec3(.93));
  }
  col+=(h2(fc+fract(T*7.))-.5)/255.;
  gl_FragColor=vec4(col,1.);
}
`;
