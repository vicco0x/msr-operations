<?php
// Local copy only. No Microsoft or Airtable credentials.
if(PHP_SAPI!=='cli-server') exit;
$_SERVER['HTTPS']='on';
$_SERVER['HTTP_HOST']='example.invalid';
if(in_array($_SERVER['REQUEST_URI'],['/applicazione/ui.js','/applicazione/style.css'],true)) return false;
if(($_SERVER['HTTP_ORIGIN']??'')==='http://127.0.0.1:19845') $_SERVER['HTTP_ORIGIN']='https://example.invalid';
function request($url,$headers=[],$body=null,$method='GET'){
    if($url===MS.'/discovery/v2.0/keys') return ['keys'=>[$GLOBALS['jwk']]];
    $data=match(explode('?',substr($url,strlen(BASE)))[0]){
        'Staff'=>['rec00000000000001'=>['Active'=>true,'entra_oid'=>'00000000-0000-0000-0000-000000000001','entra_tid'=>TENANT,'Progetti assegnati'=>['rec00000000000002']]],
        'tblIdSr8eujAaVaew'=>['rec00000000000002'=>['Assigned Staff'=>['rec00000000000001'],'Project Name'=>'Capodanno Torino','Status'=>'Confirmed','Città'=>'Torino','Start Date'=>'2026-12-31','Description'=>'<test>'],'rec00000000000003'=>['Project Name'=>'Hidden','Assigned Staff'=>['rec00000000000004']]],
        'tblw7fHOQXGCd0AA4'=>[],
        default=>throw new RuntimeException()
    };
    $records=[];
    foreach($data as $id=>$fields)$records[]=compact('id','fields');
    return compact('records');
}
function exchange($params,$invite=false){
    $key=openssl_pkey_new(['private_key_bits'=>2048,'private_key_type'=>OPENSSL_KEYTYPE_RSA]);
    $rsa=openssl_pkey_get_details($key)['rsa'];
    $GLOBALS['jwk']=['kty'=>'RSA','kid'=>'fake','use'=>'sig','n'=>b64($rsa['n']),'e'=>b64($rsa['e'])];
    $claims=['iss'=>MS.'/v2.0','tid'=>TENANT,'aud'=>LOGIN,'oid'=>'00000000-0000-0000-0000-000000000001',
        'iat'=>time(),'exp'=>time()+60,'nonce'=>$params['code']];
    return ['id_token'=>Firebase\JWT\JWT::encode($claims,$key,'RS256','fake')];
}
require 'applicazione/index.php';
