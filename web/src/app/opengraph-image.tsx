import { ImageResponse } from 'next/og';
export const alt='CLAUSELY — Contract intelligence';
export const size={width:1200,height:630};export const contentType='image/png';
export default function Image(){return new ImageResponse(<div style={{width:'100%',height:'100%',display:'flex',flexDirection:'column',justifyContent:'center',padding:90,background:'#f1efe7',color:'#174b39'}}><div style={{fontSize:24,letterSpacing:5}}>CLAUSELY</div><div style={{fontSize:68,fontWeight:700,marginTop:42}}>Contract intelligence.\nClear decisions.</div><div style={{fontSize:24,marginTop:40}}>A focused workspace for informed work.</div></div>,size);}
