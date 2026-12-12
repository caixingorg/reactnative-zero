const english:typeof copy={
 localeIndex:1,hero:'Playground',modules:'Modules',tryIt:'Try it out',controls:'Controls',motion:'Motion',storage:'Storage',device:'Device',prefs:'Preferences & privacy',online:'Online',dark:'Dark',light:'Light',close:'Close',note:'Included modules. External services require separate setup.',hint:'Pick an accent to preview the button.',preview:'Preview',pressed:'Pressed',play:'Play animation',counter:'Local counter',persist:'Reopen this panel to check the saved value.',add:'Add one',reset:'Reset',system:'System',window:'Window',density:'Density',scale:'Font scale',title:'Home',privacy:'Privacy policy',terms:'User agreement',accept:'Agree and continue',
 decline:'Not now',notice:'Read and agree to the privacy policy and user agreement to continue.',
 offline:'You are offline',toggle:'Toggle theme',revoke:'Withdraw consent',linkError:'Could not open link',
};
export function useAppCopy(){
 const {i18n}=useTranslation();
 return i18n.language==='en-US'?english:copy;
}
