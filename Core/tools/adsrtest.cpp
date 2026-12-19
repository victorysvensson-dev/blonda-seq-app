// every engine's new envelope knobs do something on a held note: slow attack (quiet at first), sustain low vs high, release short vs long
#include "blonda/seq3.hpp"
#include <cmath>
#include <cstdio>
#include <fstream>
#include <sstream>
#include <vector>
#include <memory>
#include <string>
using namespace blonda;
int main(int ac,char**av){std::ifstream f(av[1]);std::stringstream ss;ss<<f.rdbuf();Project p;std::string err;p.loadJSON(ss.str(),&err);p.master.echo=0;p.master.space=0;p.params[7].echo=0;p.params[7].space=0;
 struct T{const char*e;const char*a,*d,*s,*r;};T ts[]={{"acid","aA","aD","aS","aR"},{"sub","att","decay","sus","rel"},{"fm","att","decay","sus","rel"},{"pluck","att",0,0,"rel"},{"chip","att","dec","sus","rel"},{"super","attack","decay","sustain","release"},{"strak","attack","decay","sustain","release"},{"grime","aA","aD","aS","aR"}};
 bool all=true;
 for(auto&t:ts){ auto run=[&](float A,float D,float S,float Rr,double*o){p.inst[1]=t.e;auto sp=std::make_unique<Seq3>();Seq3&s=*sp;s.prepare(48000);s.load(p);
   auto set=[&](const char*k,float v){if(!k||v<0)return;char key[48];std::snprintf(key,48,"e.%s.%s",t.e,k);if(s.motSet(key,v))s.applyParams();};set(t.a,A);set(t.d,D);set(t.s,S);set(t.r,Rr);
   const int N=48000*5;std::vector<float>L(N),R(N);for(int i=0;i<N;i+=128){if(i==128*38)s.liveNote(7,57,.85f,true);if(i==128*1125)s.liveNote(7,57,0,false);s.render(&L[i],&R[i],128);}   // held 0.1 .. 3 s
   auto rms=[&](double a,double b){double q=0;int n=0;for(int i=(int)(a*48000);i<(int)(b*48000);++i,++n)q+=(double)L[i]*L[i]+(double)R[i]*R[i];return 10*std::log10(q/n+1e-20);};
   o[0]=rms(.12,.2);o[1]=rms(2.5,2.95);o[2]=rms(3.3,3.6);};
  double fa[3],sl[3],lo[3],hi[3],rs[3],rl[3];run(0,-1,-1,-1,fa);run(.7,-1,-1,-1,sl);run(0,.2,t.s?0.f:-1,.5f,lo);run(0,.2,t.s?1.f:-1,.5f,hi);run(0,-1,t.s?1.f:-1,0,rs);run(0,-1,t.s?1.f:-1,.8f,rl);
  const bool okA=fa[0]-sl[0]>6,okS=!t.s||hi[1]-lo[1]>10,okR=!t.s||rl[2]-rs[2]>10,ok=okA&&okS&&okR;   // Pluck: its string is gone by then, only the attack is measuredall=all&&ok;
  std::printf("%-6s attack: start %6.1f fast / %6.1f slow %s · sustain: held 2.7 s %6.1f low / %6.1f high %s · release: 0.4 s after %6.1f short / %6.1f long %s\n",t.e,fa[0],sl[0],okA?"ok":"NO",lo[1],hi[1],!t.s?"-":okS?"ok":"NO",rs[2],rl[2],okR?"ok":"NO");}
 std::puts(all?"ALL OK":"SOME FAIL");return all?0:1;}
