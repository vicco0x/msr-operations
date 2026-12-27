<?php
use Firebase\JWT\{JWT,JWK};
use phpseclib3\Crypt\{PublicKeyLoader,RSA};
const TENANT='8a13ee82-2e25-4f16-aa6f-af4eac8a1125';
const LOGIN='dacc6359-3b63-4d6d-9425-e0edca926646';
const INVITE='cdb2c916-d24d-4784-92c7-a196b52447f2';
const MS='https://login.microsoftonline.com/'.TENANT;
const TOKEN=MS.'/oauth2/v2.0/token';
const BASE='https://api.airtable.com/v0/appYzEN4yJpYopKBe/';
const ROOT='/operations';
function validId($id){return is_string($id)&&preg_match('/^rec[a-zA-Z0-9]{14}$/D',$id);}
function uuid($s){return is_string($s)&&preg_match('/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/Di',$s);}
function b64($s){return rtrim(strtr(base64_encode($s),'+/','-_'),'=');}
function request($url,$headers=[],$body=null,$method='GET'){
    $h=curl_init($url);
    curl_setopt_array($h,[CURLOPT_TIMEOUT=>12,CURLOPT_CONNECTTIMEOUT=>4,CURLOPT_RETURNTRANSFER=>true,
        CURLOPT_HTTPHEADER=>$headers,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_FOLLOWLOCATION=>false]);
    if($body!==null) curl_setopt($h,CURLOPT_POSTFIELDS,$body);
    curl_setopt($h,CURLOPT_CUSTOMREQUEST,$method);
    $out=curl_exec($h);
    $status=curl_getinfo($h,CURLINFO_RESPONSE_CODE);
    if($out===false||$status<200||$status>=300) throw new RuntimeException('Upstream',$status);
    return json_decode($out,true,64,JSON_THROW_ON_ERROR);
}
function exchange($params,$invite=false){
    global $cfg;
    $app=$invite?INVITE:LOGIN;
    $prefix=$invite?'invite':'login';
    $pem=$cfg[$prefix.'_cert'];
    $key=$cfg[$prefix.'_key'];
    $other=$cfg[($invite?'login':'invite').'_cert']??'';
    $validity=openssl_x509_parse($pem);
    if(!$validity||$validity['validFrom_time_t']>time()||$validity['validTo_time_t']<=time()) throw new RuntimeException();
    if($other!==''&&openssl_x509_check_private_key($other,$key)) throw new RuntimeException();
    if(!openssl_x509_check_private_key($pem,$key)) throw new RuntimeException();
    $header=['alg'=>'PS256','typ'=>'JWT','x5t#S256'=>b64(openssl_x509_fingerprint($pem,'sha256',true))];
    $claims=['iss'=>$app,'sub'=>$app,'aud'=>TOKEN,'nbf'=>time()-5,'exp'=>time()+180,'jti'=>bin2hex(random_bytes(20))];
    $unsigned=b64(json_encode($header)).'.'.b64(json_encode($claims));
    $rsa=PublicKeyLoader::loadPrivateKey($key);
    if(!($rsa instanceof \phpseclib3\Crypt\RSA\PrivateKey)) throw new RuntimeException();
    $signer=$rsa->withPadding(RSA::SIGNATURE_PSS)->withHash('sha256')->withMGFHash('sha256')->withSaltLength(32);
    return request(TOKEN,['Content-Type: application/x-www-form-urlencoded'],http_build_query([
        'client_id'=>$app,'client_assertion_type'=>'urn:ietf:params:oauth:client-assertion-type:jwt-bearer',
        'client_assertion'=>$unsigned.'.'.b64($signer->sign($unsigned))]+$params),'POST');
}
function identity($token,$nonce){
    $keys=request(MS.'/discovery/v2.0/keys');
    $keys['keys']=array_values(array_filter($keys['keys'],fn($k)=>($k['kty']??'')==='RSA'&&($k['use']??'')==='sig'&&($k['alg']??'RS256')==='RS256'));
    $c=JWT::decode($token,JWK::parseKeySet($keys,'RS256'));
    if(($c->iss??null)!==MS.'/v2.0'||($c->tid??null)!==TENANT||($c->aud??null)!==LOGIN||
       !is_string($c->sub??null)||$c->sub===''||!uuid($c->oid??null)||!is_int($c->exp??null)||!is_int($c->iat??null)||$c->iat>time()+60||
       ($c->azp??LOGIN)!==LOGIN||!is_string($c->nonce??null)||!hash_equals($nonce,$c->nonce)) throw new RuntimeException();
    return $c->oid;
}
// Share a rolling window across PHP workers on this host. Store timestamps only.
function airtableSlot(){
    $dir=__DIR__.'/sessions';
    if(!is_dir($dir)&&!mkdir($dir,0700)&&!is_dir($dir)) throw new RuntimeException();
    $file=fopen($dir.'/airtable-window.php','c+');
    if(!$file) throw new RuntimeException();
    $deadline=microtime(true)+5;
    try{
        do{
            if(!flock($file,LOCK_EX)) throw new RuntimeException();
            rewind($file);
            $now=microtime(true);
            $times=array_values(array_filter(array_map('floatval',explode(',',stream_get_contents($file))),
                fn($t)=>$t>$now-1.05 && $t<=$now));
            if(count($times)<5){
                $times[]=$now;
                rewind($file);
                $line=implode(',',$times);
                if(!ftruncate($file,0)||fwrite($file,$line)!==strlen($line)||!fflush($file)) throw new RuntimeException();
                return;
            }
            flock($file,LOCK_UN);
            usleep(max(1000,(int)(($times[0]+1.05-$now)*1000000)));
        }while(microtime(true)<$deadline);
        throw new RuntimeException('Airtable busy',429);
    }finally{fclose($file);}
}
function records($table,$filter,$fields,$write=false){
    global $cfg;
    $token=$cfg[$write?'invite_token':'read_token'];
    $url=BASE.$table.'?filterByFormula='.rawurlencode($filter);
    foreach($fields as $f) $url.='&fields[]='.rawurlencode($f);
    $result=[]; $offset='';
    do {
        airtableSlot();
        $data=request($url.$offset,['Authorization: Bearer '.$token]);
        if(!is_array($data['records']??null)) throw new RuntimeException('Invalid response');
        foreach($data['records'] as $r) $result[$r['id']]=$r['fields'];
        $offset=isset($data['offset'])?'&offset='.rawurlencode($data['offset']):'';
    } while($offset);
    return $result;
}
function person($oid){
    if(!uuid($oid)) return null;
    $rows=records('Staff','AND({Active}=1,{entra_tid}="'.TENANT.'",{entra_oid}="'.$oid.'")',
        ['Active','entra_tid','entra_oid','Rimosso da Entra','Progetti assegnati','Progetti gestiti']);
    $p=reset($rows); $id=key($rows);
    if(count($rows)!==1||!validId($id)||($p['Active']??false)!==true||!empty($p['Rimosso da Entra'])||
        ($p['entra_oid']??null)!==$oid||($p['entra_tid']??null)!==TENANT) return null;
    return ['id'=>$id]+$p;
}

// Only called with the HTTPS attachment URL selected by projectView.
// Never redirect the browser to the temporary bearer URL.
function streamAttachment($url){
    $ch=curl_init($url);
    $started=false;
    curl_setopt_array($ch,[
        CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_FOLLOWLOCATION=>false,
        CURLOPT_CONNECTTIMEOUT=>5,CURLOPT_TIMEOUT=>120,CURLOPT_FAILONERROR=>true,
        CURLOPT_WRITEFUNCTION=>static function($handle,$chunk) use (&$started){
            if(curl_getinfo($handle,CURLINFO_RESPONSE_CODE)!==200) return 0;
            $started=true;
            echo $chunk;
            return strlen($chunk);
        }
    ]);
    if(!curl_exec($ch)||curl_getinfo($ch,CURLINFO_RESPONSE_CODE)!==200){
        if($started){error_log('MSR download interrupted');exit;}
        header_remove('Content-Disposition');
        throw new RuntimeException('Download unavailable');
    }
}
