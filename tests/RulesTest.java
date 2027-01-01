package sy.mithaq.daily;
public final class RulesTest {
 static void check(boolean ok){if(!ok)throw new AssertionError();}
 static String test(boolean suspended,boolean am,boolean pm,boolean active,boolean pending,long bank,long continuous){
  return Rules.task(suspended,am,pm,active,pending,bank,30*60000L,continuous,300000,true);
 }
 public static void main(String[] args){
  long t=Rules.advance(0,20*60000L,1800000,true);
  check(t==1200000);
  t=Rules.advance(t,2*3600000L,1800000,false);
  check(t==1200000);
  t=Rules.advance(t,10*60000L,1800000,true);
  check("q".equals(test(false,false,false,true,false,t,600000)));
  check("".equals(test(false,false,false,true,false,t,299999)));
  check("q".equals(test(false,false,false,true,false,t,300000)));
  check("".equals(test(false,false,false,false,false,t,900000)));
  check("".equals(test(true,true,true,true,true,t,900000)));
  check("am".equals(test(false,true,true,false,true,t,0)));
  check("pm".equals(test(false,false,true,false,false,0,0)));
  check("q".equals(test(false,false,false,true,true,0,0)));
  check(!Rules.within(419,420,660)&&Rules.within(420,420,660)&&Rules.within(659,420,660)&&!Rules.within(660,420,660));
  check(!Rules.within(959,960,1200)&&Rules.within(960,960,1200)&&Rules.within(1199,960,1200)&&!Rules.within(1200,960,1200));
  check(Rules.advance(0,8*3600000L,600000,true)==600000);
  check(Rules.nextDelay(false,false,0,-1)==60000);
  check(Rules.nextDelay(true,false,0,-1)==5000);
  check(Rules.nextDelay(true,true,2400)==1000);
  check(Rules.nextDelay(false,true,850)==850);
  check(Rules.nextDelay(false,false,20000,500,60000)==500);
  check(Rules.nextDelay(true,false,1500,300,140)==140);
  check(Rules.nextDelay(true,false,1)==50);
  System.out.println("Scheduling tests passed");
 }
}
