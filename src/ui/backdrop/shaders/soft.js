/* Soft pass: gas, cloud and satin, drawn at reduced resolution into a texture. */
export default String.raw`
/* ---------- soft layer: gas, cloud, satin (drawn at reduced resolution) ---------- */
vec4 nebS(vec2 u,vec2 oc,float orR){
  vec2 v=u+M*.012;
  float t=T*.01*(1.+E*1.4);
  vec3 p=vec3(v*1.2,t);
  vec2 q=vec2(fbm4(p),fbm4(p+vec3(5.2,1.3,2.1)));
  vec2 r=vec2(fbm4(p+vec3(1.9*q,0.)+vec3(1.7,9.2,t)),fbm4(p+vec3(1.9*q,0.)+vec3(8.3,2.8,-t)));
  float f=fbm(p+vec3(2.4*r,t));
  float fil=ridge(vec3(v*2.,t*.7)+vec3(1.6*r,0.));
  vec2 dc=v-oc;
  float band=exp(-pow((v.y-oc.y*.5+.3*v.x)/.5,2.));
  float core=exp(-length(dc-vec2(.08,.02))*3.);
  float em=pow(f,2.6)*(.3+1.6*band)+core*.9*f*f+pow(fil,6.)*1.4*band*f;
  em*=1.+TK*.35*sin(length(dc)*45.-T*7.)*exp(-length(dc)*4.);
  vec3 rose=vec3(1.,.22,.42),teal=vec3(.12,.72,.86),vio=vec3(.48,.3,1.),gold=vec3(1.,.66,.32);
  vec3 tint=mix(vio,rose,smoothstep(.3,.68,q.x));
  tint=mix(tint,teal,smoothstep(.5,.66,r.y+q.y*.4-.18)*.9);
  tint=mix(tint,mix(gold,vec3(1.,.8,.9),.5),clamp(core*1.1,0.,.55));
  vec3 col=tint*em*1.15*(1.+E*.35);
  float dr=fbm4(vec3(v*2.6,9.)+vec3(r*1.5,t));
  float dust=smoothstep(.4,.62,dr);
  float rim=smoothstep(.37,.43,dr)*(1.-smoothstep(.43,.5,dr));
  col*=1.-dust*.93;
  col+=mix(gold,rose,.4)*rim*band*f*.9;
  float lu=dot(col,vec3(.3,.59,.11));col=max(mix(vec3(lu),col,1.35),0.);
  col+=vec3(.008,.006,.018);
  return vec4(col,1.-dust*.78);
}
vec3 aurora(vec2 u){
  vec3 c=vec3(0.);
  float t=T*(1.+E*.9);
  for(int i=0;i<5;i++){
    float fi=float(i);
    float x=u.x;
    float fold=.08*sin(x*2.1+t*.11+fi*1.9)+.045*sin(x*4.7-t*.17+fi*.7)+.12*(fbm4(vec3(x*.7+fi*3.,fi,t*.02))-.5);
    float base=-.02+fi*.05+fold;
    float dy=u.y-base;
    if(dy<-.04)continue;
    float h=.15+.06*fi+.05*sin(x*1.3+t*.07+fi);
    float fall=exp(-max(dy,0.)/h*2.1)*smoothstep(-.006,.002,dy);
    float rx=x*60.+fold*110.+t*(.22+fi*.05);
    float rays=.4+.6*pow(n3(vec3(rx,fi*7.,t*.4)),1.5);
    rays*=.7+.3*n3(vec3(x*10.,fi,t*.25));
    float pulse=.55+.45*pow(.5+.5*sin(x*2.6-t*.55+fi*2.),3.);
    vec3 lo=fi<.5?vec3(.1,1.,.62):(fi<1.5?vec3(.2,.55,1.):(fi<2.5?vec3(.55,.32,1.):(fi<3.5?vec3(.12,.85,.85):vec3(.85,.3,1.))));
    vec3 col=mix(lo,vec3(.32,.42,1.),smoothstep(0.,h*.7,dy));
    col=mix(col,vec3(.75,.25,1.),smoothstep(h*.45,h*1.5,dy));
    c+=col*fall*rays*pulse*(.8-fi*.1);
  }
  return c*1.25*(1.+.5*E)*(1.+TK*.25*sin(u.x*20.-T*6.));
}
vec4 aurS(vec2 u){
  vec3 sky=mix(vec3(.02,.05,.09),vec3(.012,.008,.04),smoothstep(-.2,.45,u.y));
  sky+=vec3(.05,.12,.16)*exp(-max(u.y+.1,0.)*7.)*.5;
  vec3 a=aurora(u);
  return vec4(sky+a,1.-clamp(dot(a,vec3(.33))*1.1,0.,.8));
}
float silkH(vec2 p,vec2 w,float t){return sin(p.x*2.3+p.y*1.2+w.x*3.2+t)+.65*sin(-p.x*1.4+p.y*2.6+w.y*3.+t*1.3)+.3*sin(p.x*4.1-p.y*.7+w.x*2.+t*.7);}
vec4 ivoryS(vec2 u){
  float t=T*.05*(1.+E);
  vec2 v=u*1.4;
  vec2 w=vec2(fbm4(vec3(v*.5,t*.3)),fbm4(vec3(v*.5+5.,t*.3)));
  float e=.004;
  float h0=silkH(v,w,t),hx=silkH(v+vec2(e,0.),w,t),hy=silkH(v+vec2(0.,e),w,t);
  vec3 n=normalize(vec3(-(hx-h0)/e*.26,-(hy-h0)/e*.26,1.));
  vec3 L=normalize(vec3(-.45,.55,.7));
  float d=max(dot(n,L),0.);
  float y=clamp(u.y*.9+.55,0.,1.);
  vec3 base=mix(vec3(.7,.62,.5),vec3(.97,.95,.91),smoothstep(.0,.95,y));
  vec3 col=base*(.55+.5*d);
  col=mix(col,vec3(.5,.41,.29),(1.-smoothstep(.25,.75,d))*.38);
  float sp=pow(max(dot(n,normalize(L+vec3(0.,0.,1.))),0.),26.);
  col+=vec3(1.,.8,.42)*sp*.32;
  float s=fract(T*.025)*4.-2.;
  float sweep=exp(-pow((u.x*.85+u.y*.5-s)/.14,2.));
  col=mix(col,col*vec3(1.02,.88,.6)+vec3(.04,.025,0.),sweep*.55*(.3+.7*d));
  return vec4(clamp(col,0.,1.),1.);
}
/* clear sky: morning sky, soft clouds, sun in the top right corner */
vec2 sunP(){return vec2(.5*R.x/R.y-.16,.4);}
vec4 skyS(vec2 u){
  float t=T*(.008+.01*E),y=u.y;
  vec3 col=mix(vec3(.95,.97,1.),vec3(.7,.84,.97),smoothstep(-.55,.05,y));
  col=mix(col,vec3(.38,.62,.92),smoothstep(0.,.6,y));
  vec2 sp=sunP();float sd=length(u-sp);
  col=mix(col,vec3(1.,.97,.9),clamp((exp(-sd*2.4)*.42+exp(-sd*9.)*.5)*(1.+TK*.08),0.,1.));
  vec2 p=u*vec2(1.25,2.6)+vec2(t*1.8,0.);
  float q=fbm4(vec3(p*.6,t*.4));
  vec2 w=p+vec2(q*.9,q*.3);
  float f=fbm(vec3(w,t*.25)),f2=fbm(vec3(w+normalize(sp-u)*vec2(.05,.11),t*.25));
  float m=smoothstep(-.22,.2,y)*(.55+.45*smoothstep(0.,.45,y));
  float cl=smoothstep(.44,.74,f)*m,lit=clamp(.6+(f-f2)*6.,0.,1.);
  col=mix(col,mix(vec3(.78,.84,.93),vec3(1.,.99,.97),lit),cl*.9);
  float ci=smoothstep(.55,.85,fbm4(vec3(u.x*.9+t,u.y*9.,t*.2)))*smoothstep(.05,.4,y);
  col=mix(col,vec3(1.),ci*.22);
  return vec4(clamp(col,0.,1.),1.);
}
/* glass studio: daylight moving behind frosted glass */
vec4 glaS(vec2 u){
  float t=T*(.05+.06*E);
  vec3 col=mix(vec3(.86,.9,.93),vec3(.975,.98,.99),smoothstep(-.6,.5,u.y));
  vec2 d=normalize(vec2(.55,-1.));
  float sh=pow(.5+.5*sin(dot(u,vec2(-d.y,d.x))*7.+t*.7+2.*fbm4(vec3(u*1.5,t*.2))),3.);
  col+=vec3(1.,.99,.95)*sh*.12;
  vec2 p=u*3.;float c=0.;
  for(int i=0;i<3;i++){float fi=float(i);p+=vec2(sin(p.y*1.3+t+fi),cos(p.x*1.1-t*.8+fi*2.))*.45;c+=.5+.5*sin(p.x+p.y);}
  c=pow(c/3.,4.);
  col+=mix(vec3(.75,.92,.9),vec3(.8,.88,1.),.5+.5*sin(u.x*1.3+t*.3))*c*.2;
  vec2 a=u-vec2(.6,-.2),b=u-vec2(-.7,.3);
  col=mix(col,vec3(.76,.92,.89),.42*exp(-dot(a,a)*2.));
  col=mix(col,vec3(.8,.87,.99),.42*exp(-dot(b,b)*2.));
  return vec4(clamp(col,0.,1.),1.);
}
/* fresh paper: a slow watercolour wash, calmer in the middle */
vec4 papS(vec2 u){
  float t=T*(.02+.02*E);
  vec3 col=vec3(.985,.98,.965);
  vec2 p=u*1.1;
  float a=fbm(vec3(p+vec2(t,-t*.6),t*.3)),b=fbm(vec3(p*1.3+vec2(-t*.8,t*.5)+7.,t*.25)),c=fbm(vec3(p*.9+vec2(t*.4,t*.7)+13.,t*.2));
  float k=.55+.45*smoothstep(.2,.8,length(u));
  float ea=smoothstep(.48,.5,a)-smoothstep(.5,.56,a);
  col=mix(col,vec3(.76,.91,.86),smoothstep(.46,.62,a)*.6*k);
  col=mix(col,vec3(.79,.87,.99),smoothstep(.48,.64,b)*.55*k);
  col=mix(col,vec3(.99,.86,.79),smoothstep(.5,.66,c)*.5*k);
  col*=1.-ea*.07*k;
  return vec4(col,1.);
}
void main(){
  vec2 fc=gl_FragCoord.xy-OFF;
  vec2 u=(fc-.5*R)/R.y;
  vec2 oc=(ORB.xy-.5*R)/R.y;float orR=ORB.z/R.y;
  vec4 c=vec4(0.,0.,0.,1.);
  if(TH==0)c=nebS(u,oc,orR);
  else if(TH==1)c=aurS(u);
  else if(TH==3)c=ivoryS(u);
  else if(TH==6)c=skyS(u);
  else if(TH==7)c=glaS(u);
  else if(TH==8)c=papS(u);
  gl_FragColor=vec4(sqrt(clamp(c.rgb/KS,0.,1.)),c.a);
}
`;
