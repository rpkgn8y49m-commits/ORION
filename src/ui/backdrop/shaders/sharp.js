/* Sharp pass: stars, edges and detail at full resolution, sampling the soft layer. */
export default String.raw`
/* ---------- sharp layer: stars, edges and detail at full screen resolution ---------- */
uniform sampler2D G;
uniform vec4 FR;
uniform vec2 FS;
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
  float w2=max(px*px*(.28+b*.5),pd*pd*.55);
  float core=exp(-l2/w2);
  float halo=b*px*px*.35/(l2+px*px*.6)*(1.-smoothstep(.02,.2,l2));
  float t=h2(id+5.5);
  vec3 col=t<.2?vec3(.66,.77,1.):(t<.33?vec3(1.,.82,.62):vec3(1.,.97,.93));
  return col*(core*(.45+b)+halo)*tw;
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
  float core=exp(-l*l/max(px*px*1.6,pd*pd));
  float glow=px*px*3./(l*l+px*px*1.2);
  float sw=max(px*.45,pd*.7);
  float sp=exp(-abs(d.y)/sw)*max(0.,1.-abs(d.x)/.2)+exp(-abs(d.x)/sw)*max(0.,1.-abs(d.y)/.2);
  float fade=1.-smoothstep(.2,.48,l);
  vec3 col=h2(id+1.1)<.5?vec3(.78,.87,1.):vec3(1.,.92,.78);
  return col*b*(core*2.+glow*.7+sp*.45)*fade*tw;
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
/* nebular */
vec3 nebC(vec2 u){
  vec4 g=G2(u);
  return g.rgb+stars(u,1.)*g.a+hero(u,.16,1.)*mix(.35,1.,g.a)+meteor(u,14.,.3)*g.a;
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
  vec3 sky=g.rgb+(stars(p,1.)*mix(1.,.45,refl)+(hero(p,.06,21.)+meteor(p,12.,.2))*(1.-refl))*g.a;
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
  return col;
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
  vec3 g=glowF(vec2(u.x-fx*fw*.7,u.y),t)*(1.+TK*.12*sin(T*6.));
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
/* clear sky */
vec3 skyC(vec2 u){
  vec3 col=G2(u).rgb;
  float sd=length(u-vec2(.5*R.x/R.y-.16,.4));
  return col+vec3(1.,.97,.9)*exp(-sd*40.)*.25;
}
/* fresh paper: fine fibre grain */
vec3 papC(vec2 u){
  vec3 col=G2(u).rgb;
  vec2 f=gl_FragCoord.xy/DP;
  float g=n3(vec3(f.x*.9,f.y*.22,1.))*.6+n3(vec3(f.x*.25,f.y*.9,5.))*.4;
  col*=1.-(g-.5)*.035;
  col+=(h2(floor(gl_FragCoord.xy))-.5)*.01;
  return col;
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
  else col=papC(u);
  col*=1.+BR*(TH==3||TH>=6?.035:.1); // breathes with the voice
  float od=length(u-oc);
  float gl=exp(-max(od-orR,0.)*8.)*smoothstep(orR*.85,orR*1.02,od);
  vec2 vv=fc/R-.5;
  if(TH==3||TH>=6){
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
