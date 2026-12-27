// A depth-limited Gaussian integral along each view ray. The radial width grows
// with distance from the reflector, so occluders cut the shaft at their surface.
export const volumeGLSL=`
  uniform mat4 viewToWorld;
  uniform vec3 eye,beamA,beamB;
  uniform float beams,pan,clock;
  varying vec3 ray;
  float shaft(vec3 origin,vec3 target,float spread,float extent,vec3 rd){
    vec3 axis=normalize(target-origin),w=origin-eye;
    float b=dot(axis,rd),c=max(.001,1.-b*b);
    float nearest=(dot(w,rd)-b*dot(w,axis))/c;
    float t=max(0.,nearest);
    vec3 v=t*rd-w;
    float along=dot(v,axis);
    float r=.07+max(0.,along)*spread;
    vec3 d=v-axis*along;
    float width=r*inversesqrt(c);
    float vis=smoothstep(-1.,1.,(extent-nearest)/width)*smoothstep(-1.,1.,nearest/width);
    float scatter=mix(.44,1.,smoothstep(.1,.7,dot(rd,-axis)))*exp(-dot(d,d)/(r*r))*vis*min(3.,width/r)*.68/(.31+r);
    scatter*=smoothstep(-.2,.3,along)*(1.-smoothstep(13.,25.,along));
    float l=length(cross(w,rd));
    float flare=step(.0,dot(w,rd))*smoothstep(-.08,.08,extent-dot(w,rd))*(.64*exp(-l*2.1)+2.8*exp(-l*11.));
    return scatter+flare;
  }
  vec3 shafts(float depth){
    vec3 rd=normalize(ray);
    float t=depth*length(ray);
    vec3 color=vec3(0.);
    for(int i=0;i<2;i++){
      float side=float(i)*2.-1.;
      vec3 lamp=vec3(side*9.65,10.48,-8.52);
      float a=pan+.19*sin(clock*.21+side);
      vec3 aim=vec3(sin(a)*3.,1.,8.);
      vec3 radiance=i==0?beamA:beamB;
      float power=shaft(lamp,aim,.049,t,rd)+.54*shaft(lamp+vec3(-.52*side,0.,-.35),aim+vec3(3.7*side,-1.,1.),.023,t,rd);
      power+=.74*shaft(vec3(6.3*side,13.4,5.),vec3(-4.*side,1.5,10.+sin(a)*5.),.059,t,rd);
      power+=.37*shaft(vec3(8.1*side,10.,14.6),vec3(-3.*side+sin(a)*5.,2.,3.),.059,t,rd);
      color+=radiance*power;
    }
    return color*beams;
  }
`
