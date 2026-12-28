<?php
// Router for the disposable CLI test container only. No live HTTP requests.
if (PHP_SAPI !== 'cli-server') exit;
$host = $_SERVER['HTTP_HOST'] ?? '';
if (!preg_match('/^127\.0\.0\.1:[0-9]+$/D', $host)) {
    http_response_code(400);
    exit;
}
if (($_SERVER['HTTP_ORIGIN'] ?? '') === 'http://'.$host) {
    $_SERVER['HTTP_ORIGIN']='https://example.invalid';
}
$_SERVER['HTTPS']='on';
$_SERVER['HTTP_HOST']='example.invalid';
$path=explode('?',$_SERVER['REQUEST_URI'])[0];
if (in_array($path, ['/operations/ui.js','/operations/style.css','/operations/manifest.webmanifest','/operations/icon.svg'],true)) return false;

function scenario(){
    return $_SERVER['HTTP_X_FIXTURE_CASE'] ?? 'guest';
}
function rec($n){
    return sprintf('rec%014d',$n);
}
function fakeOid($n){
    return sprintf('00000000-0000-4000-8000-%012d',$n);
}
function streamAttachment($url){
    if ($url!=='https://example.airtableusercontent.com/mock') throw new RuntimeException('Unexpected file');
    exit('MSR local attachment');
}
function connectInviteDb(){
    global $db;
    if(scenario()!=='availability') throw new RuntimeException('Unexpected fixture connection');
    $db=new PDO('mysql:host=msr-test-db;dbname=Sql1031595_2;charset=utf8mb4','root','fixture',
        [PDO::ATTR_ERRMODE=>PDO::ERRMODE_EXCEPTION,PDO::ATTR_EMULATE_PREPARES=>false]);
}
function graphAccess(){
    if(scenario()!=='availability') throw new RuntimeException('Unexpected fixture Graph grant');
    return 'fixture';
}
function availabilityFixture(&$stored,$url,$body,$method){
    if($method==='POST'&&$url==='https://graph.microsoft.com/v1.0/invitations'){
        $fields=json_decode($body,true);
        if($fields['invitedUserEmailAddress']!=='availability@example.invalid') throw new RuntimeException();
        $stored['calls']=($stored['calls']??0)+1;
        file_put_contents('/tmp/availability-fixture.json',json_encode($stored),LOCK_EX);
        return ['invitedUser'=>['id'=>fakeOid(81)]];
    }
    if($method==='PATCH'){
        $fields=json_decode($body,true)['fields'];
        $id=basename($url);
        $stored[$id]=$fields;
        file_put_contents('/tmp/availability-fixture.json',json_encode($stored),LOCK_EX);
        return ['id'=>$id,'fields'=>$fields];
    }
    throw new RuntimeException('Unexpected fixture mutation');
}
function request($url,$headers=[],$body=null,$method='GET'){
    if ($url===MS.'/discovery/v2.0/keys') return ['keys'=>[$GLOBALS['jwk']]];
    $stored=is_file('/tmp/availability-fixture.json')?json_decode(file_get_contents('/tmp/availability-fixture.json'),true):[];
    if(scenario()==='availability'&&$method!=='GET') return availabilityFixture($stored,$url,$body,$method);
    if (!str_starts_with($url,BASE)||$method!=='GET'||scenario()==='outage') throw new RuntimeException('Simulated outage');
    [$table,$args]=explode('?',substr($url,strlen(BASE)),2);
    parse_str($args,$query);
    $formula=$query['filterByFormula'];
    $staff=[
        rec(1)=>['Active'=>true,'entra_oid'=>fakeOid(1),'entra_tid'=>TENANT,'Employment Type'=>'Freelance','Progetti assegnati'=>[rec(2)]],
        rec(7)=>['Active'=>true,'entra_oid'=>fakeOid(7),'entra_tid'=>TENANT,'Employment Type'=>'Internal','Progetti gestiti'=>[rec(2)]],
        rec(8)=>['Active'=>true,'entra_oid'=>fakeOid(8),'entra_tid'=>TENANT],
    ];
    if(scenario()==='deactivated') $staff[rec(1)]['Active']=false;
    if(scenario()==='removed') $staff[rec(1)]['Rimosso da Entra']=true;
    if(scenario()==='duplicate') $staff[rec(9)]=$staff[rec(1)];
    $long=scenario()==='long'?str_repeat('Montaggio',28):'';
    $project=[
        'Assigned Staff'=>scenario()==='revoked'?[]:[rec(1)],'Project Manager'=>[rec(7)],
        'Project Name'=>'Capodanno Torino'.$long,'Status'=>'Confirmed','Città'=>'Torino',
        'Venue Name'=>'Piazza Castello','Venue Map URL'=>'https://maps.google.com/?q=Piazza+Castello+Torino',
        'Start Date'=>'2026-12-31','End Date'=>'2027-01-01',
        'Montaggio'=>'2026-12-31T09:00:00Z','Fine Montaggio'=>'2026-12-31T15:00:00Z',
        'Smontaggio'=>'2027-01-01T01:00:00Z','Fine Smontaggio'=>'2027-01-01T05:00:00Z',
        'TAG'=>'Concerto','Colore'=>'Blu','Tasks'=>[rec(6),rec(10)],
        'File squadra'=>[
            ['id'=>'att00000000000001','filename'=>'Planimetria palco'.$long.'.pdf','url'=>'https://example.airtableusercontent.com/mock'],
            ['id'=>'att00000000000002','filename'=>'untrusted.pdf','url'=>'https://example.invalid/ignore']
        ],
        'Description'=>'Ritrovo della squadra al punto di carico. Portare il pass tecnico.'.($long?'<test>':'')
    ];
    $shift=['persona'=>[rec(1)],'pubblicazione'=>[rec(4)],'commessa'=>rec(2),'destinazione'=>'Commessa',
        'presenza'=>'Presente','inizio'=>'2026-12-31T09:00:00Z','fine'=>'2026-12-31T17:00:00Z',
        'ruolo'=>'Tecnico luci','incarico'=>'Montaggio e puntamento fari','luogo'=>'Palco principale','mezzo'=>'Bilico',
        'alloggio'=>'Hotel di prova','mappa_alloggio'=>'https://maps.example.invalid/hotel'];
    $rows=match($table){
        'Staff'=>array_filter($staff,fn($s)=>str_contains($formula,$s['entra_oid'])),
        'tblyavHvuRMgheAtn'=>[rec(7)=>['Name'=>'Responsabile di prova']],
        'tblIdSr8eujAaVaew'=>[rec(2)=>$project,rec(11)=>['Assigned Staff'=>[rec(8)],'Project Name'=>'PRIVATE_other']],
        'tblw7fHOQXGCd0AA4'=>[rec(3)=>$shift,rec(12)=>['persona'=>[rec(8)],'incarico'=>'PRIVATE_shift']+$shift],
        'tblzcDNTjgikJtFh7'=>[rec(4)=>['stato'=>scenario()==='draft'?'Bozza':'Pubblicata','piano'=>[rec(5)],'numero_pubblicazione'=>1]],
        'tblonapGA0tfUB6ZG'=>[rec(5)=>['giorno'=>'2026-12-31','pubblicazione_corrente'=>[rec(4)],'numero_pubblicazione'=>1]],
        'tbl9KfCc3CYR44vME'=>[
            rec(6)=>['Project'=>[rec(2)],'Assignee'=>[rec(1)],'Task'=>'Verifica cablaggi','Status'=>'To Do','Priority'=>'Alta','Due Date'=>'2026-12-31'],
            rec(10)=>['Project'=>[rec(2)],'Assignee'=>[rec(8)],'Task'=>'PRIVATE_task']
        ],
        'tblRltjAaALGU4o97'=>[],
        'tbl9XH4MW3ZlEnoLU'=>str_contains($formula, hash('sha256',str_repeat('a',32)))?
          [rec(13)=>['Commessa ID'=>rec(2),'Staff ID'=>rec(1),'Ambito'=>'technician','Scadenza Unix'=>time()+(scenario()==='late'?-60:60)]]:[],
        default=>throw new RuntimeException('Unexpected fixture table')
    };
    if(scenario()==='availability'){
        $rows=match($table){
            'tblyavHvuRMgheAtn'=>str_contains($formula,rec(81))&&!str_starts_with($formula,'AND(')
                ?[rec(81)=>($stored[rec(81)]??[])+['Active'=>true,'Employment Type'=>'Freelance','Email'=>'availability@example.invalid']]:[],
            'tblIdSr8eujAaVaew'=>[rec(2)=>['Assigned Staff'=>[rec(81)],'Start Date'=>'2099-12-29','End Date'=>'2099-12-30']+$project],
            'tblRltjAaALGU4o97'=>[rec(82)=>($stored[rec(82)]??[])+[
                'Tecnico'=>[rec(81)],'Commessa'=>[rec(2)],'Dal'=>'2099-12-29','Al'=>'2099-12-30',
                'Stato'=>($_SERVER['HTTP_X_FIXTURE_SENT']??'')==='1'?'In attesa':'Da inviare'
            ]],
            default=>[]
        };
    }
    $records=[];
    foreach($rows as $id=>$row){
        $fields=array_intersect_key($row,array_flip($query['fields']));
        $records[]=compact('id','fields');
    }
    return compact('records');
}

function exchange($params,$invite=false){
    if($invite||scenario()==='microsoft') throw new RuntimeException('Simulated identity failure');
    [$nonce,$challenge]=explode('.',$params['code'],2);
    if(!hash_equals($challenge,b64(hash('sha256',$params['code_verifier'],true)))||
        $params['redirect_uri']!=='https://example.invalid/operations/auth/callback') throw new RuntimeException('Wrong code exchange');
    $key=openssl_pkey_new(['private_key_bits'=>2048,'private_key_type'=>OPENSSL_KEYTYPE_RSA]);
    $rsa=openssl_pkey_get_details($key)['rsa'];
    $GLOBALS['jwk']=['kty'=>'RSA','kid'=>'fake','use'=>'sig','n'=>b64($rsa['n']),'e'=>b64($rsa['e'])];
    $user=match(scenario()){'internal'=>7,'empty'=>8,'unknown'=>90,default=>1};
    $claims=['iss'=>MS.'/v2.0','tid'=>TENANT,'aud'=>LOGIN,'oid'=>fakeOid($user),'sub'=>'identity-'.$user,
        'iat'=>time(),'exp'=>time()+60,'nonce'=>$nonce];
    $claims=match(scenario()){
        'wrong_nonce'=>['nonce'=>'wrong'],'wrong_tenant'=>['tid'=>fakeOid(50)],
        'wrong_audience'=>['aud'=>fakeOid(51)],'wrong_issuer'=>['iss'=>'https://example.invalid'],
        'old_token'=>['exp'=>time()-300],'no_oid'=>['oid'=>null],default=>[]
    }+$claims;
    if(scenario()==='wrong_signature') $key=openssl_pkey_new(['private_key_bits'=>2048,'private_key_type'=>OPENSSL_KEYTYPE_RSA]);
    return ['id_token'=>Firebase\JWT\JWT::encode($claims,$key,'RS256','fake')];
}

// Simulate the passage of time without modifying application code or issuing a session.
if(scenario()==='elapsed'&&isset($_COOKIE['__Secure-MSR'])){
    session_save_path(getcwd().'/operations/private/sessions');
    session_name('__Secure-MSR');
    session_start(['use_strict_mode'=>1]);
    if(isset($_SESSION['until'])) $_SESSION['until']=time()-60;
    session_write_close();
}
require 'operations/index.php';
