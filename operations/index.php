<?php
ini_set('display_errors','0');
ini_set('log_errors','1');
ini_set('zend.exception_ignore_args','1');
header('Cache-Control: private, no-store');
header('Referrer-Policy: no-referrer');
header('Permissions-Policy: camera=(), microphone=(), geolocation=()');
header('X-Robots-Tag: noindex, nofollow');
header('X-Content-Type-Options: nosniff');
header("Content-Security-Policy: default-src 'none'; script-src 'self'; style-src 'self'; manifest-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'");
function assetUrl($name){
    return ROOT.'/'.$name.'?v='.substr(hash_file('sha256',__DIR__.'/'.$name),0,12);
}
function go($url): never {
    header('Location: '.$url,true,303); exit;
}
function page($status,$title,$body='',$view=null): never {
    http_response_code($status);
    header('Content-Type: text/html; charset=utf-8');
    $template=require __DIR__.'/private/'.($view?'workspace':'login').'.php';
    $meta='';
    if($view){
        header('Referrer-Policy: same-origin');
        require_once __DIR__.'/private/view.php';
        if(isset($view['event'])){
            $template=str_replace(' aria-current="page"','',$template);
            $meta=eventMeta($view['event']['fields']);
            $body=eventBody($view);
        }else $body=projectList($view);
        $body.='<script defer src="'.assetUrl('ui.js').'" ></script>';
    }elseif(!$body){
        $body='<p>Controlla il link o chiedi al responsabile di verificare la tua assegnazione.</p><a href="'.ROOT.'/" >Torna alle commesse</a>';
    }
    echo strtr($template,['MSR_ROOT'=>ROOT,'STYLE_URL'=>assetUrl('style.css'),'MANIFEST_URL'=>assetUrl('manifest.webmanifest'),'ICON_URL'=>assetUrl('icon.svg'),'TITLE'=>htmlspecialchars($title,ENT_QUOTES),'EVENT_META'=>$meta,'CONTENT'=>$body]);
    exit;
}
function forget(){
    $_SESSION=[]; session_destroy();
    setcookie('__Secure-MSR','',['expires'=>1,'path'=>ROOT,'secure'=>true,'httponly'=>true,'samesite'=>'Lax']);
}
try {
    require __DIR__.'/private/core.php';
    require __DIR__.'/private/vendor/autoload.php';
    $cfg=require __DIR__.'/private/config.php';
    $origin=$cfg['origin'];
    if(!preg_match('~^https://[a-z0-9.-]+$~D',$origin)||$origin!=='https://'.($_SERVER['HTTP_HOST']??'')||
        !in_array($_SERVER['HTTPS']??'',['on','1'],true)) throw new RuntimeException();
    $route=explode('?',$_SERVER['REQUEST_URI'])[0];
    if($route===ROOT) go(ROOT.'/');
    if(!str_starts_with($route,ROOT.'/')) page(404,'Pagina non disponibile');
    $path=substr($route,strlen(ROOT));
    $method=$_SERVER['REQUEST_METHOD'];
    if($path==='/api/link-codes'){
        header('Content-Type: application/json');
        $n=filter_var($_GET['count']??null,FILTER_VALIDATE_INT);
        if($method!=='POST'||$n<1||$n>25){http_response_code(400);exit('{"error":"invalid_request"}');}
        $codes=[];
        while($n--){
            $code=bin2hex(random_bytes(16));
            $codes[]=['code'=>$code,'hash'=>hash('sha256',$code)];
        }
        header('Content-Type: application/json');
        exit(json_encode(compact('codes')));
    }
    if(preg_match('~^/availability/([0-9a-f]{64})$~D',$path,$availability)){
        require __DIR__.'/private/invites.php';
        availabilityPage($availability[1],$method);
    }
    if($path==='/hooks/invita'){
        require __DIR__.'/private/invites.php';
        hook();
    }
    if($method!==($path==='/auth/logout'?'POST':'GET')) page(405,'Metodo non disponibile');
    $sessions=__DIR__.'/private/sessions';
    if(!is_dir($sessions)&&!mkdir($sessions,0700)&&!is_dir($sessions)) throw new RuntimeException();
    session_save_path($sessions);
    ini_set('session.use_trans_sid','0');
    session_name('__Secure-MSR');
    session_set_cookie_params(['path'=>ROOT,'secure'=>true,'httponly'=>true,'samesite'=>'Lax']);
    if(!session_start(['use_strict_mode'=>1,'use_only_cookies'=>1,'cache_limiter'=>'','gc_maxlifetime'=>28800])) throw new RuntimeException();
    if($path==='/auth/logout'){
        if(($_SERVER['HTTP_ORIGIN']??'')!==$origin) page(403,'Richiesta non valida');
        forget(); go(ROOT.'/');
    }
    $callback=$origin.ROOT.'/auth/callback';
    $pattern='~^/event/(rec[a-zA-Z0-9]{14})(?:/file/(att[a-zA-Z0-9]{14}))?$~D';
    if($path==='/auth/login'){
        if(!session_regenerate_id(true)) throw new RuntimeException();
        $next=$_GET['next']??'';
        if(!is_string($next)||!preg_match($pattern,$next)) $next='/';
        $nonce=b64(random_bytes(32)); $state=b64(random_bytes(32)); $verifier=b64(random_bytes(48));
        $_SESSION=['pending'=>compact('next','nonce','state','verifier')+['until'=>time()+300]];
        go(MS.'/oauth2/v2.0/authorize?'.http_build_query(['client_id'=>LOGIN,'response_type'=>'code','redirect_uri'=>$callback,
            'scope'=>'openid profile','prompt'=>'select_account','nonce'=>$nonce,'state'=>$state,
            'code_challenge_method'=>'S256','code_challenge'=>b64(hash('sha256',$verifier,true))]));
    }
    if($path==='/auth/callback'){
        $p=$_SESSION['pending']??null; $_SESSION=['resume'=>$p['next']??'/'];
        if(!$p||!is_string($p['next']??null)||($p['next']!=='/'&&!preg_match($pattern,$p['next']))||$p['until']<=time()||!is_string($_GET['code']??null)||!is_string($_GET['state']??null)||!hash_equals($p['state'],$_GET['state'])) go(ROOT.'/auth/failed');
        try {
            $token=exchange(['grant_type'=>'authorization_code','code'=>$_GET['code'],'redirect_uri'=>$callback,'code_verifier'=>$p['verifier']]);
            $oid=identity($token['id_token'],$p['nonce']);
        } catch(Throwable){go(ROOT.'/auth/failed');}
        $person=person($oid);
        if(!$person) go(ROOT.'/auth/inactive');
        if(!session_regenerate_id(true)) throw new RuntimeException();
        $_SESSION=['tid'=>TENANT,'until'=>time()+28800,'oid'=>$oid,'staff'=>$person['id']];
        go(ROOT.$p['next']);
    }
    if($path==='/auth/failed'||$path==='/auth/inactive'){
        $retry=ROOT.'/auth/login?next='.rawurlencode($_SESSION['resume']??'/');
        if($path==='/auth/failed') page(403,'Accesso Microsoft non completato',
            '<p>La sessione può essere scaduta. Riprova con l’indirizzo che ha ricevuto l’invito.</p><a href="'.$retry.'">Riprova</a>');
        page(403,'Accesso Operations non attivo',
            '<p>Verifica di aver scelto l’account invitato. Se è quello corretto, chiedi al responsabile di verificare il tuo accesso.</p><a href="'.$retry.'">Cambia account</a>');
    }
    if(preg_match('~^/e/([a-f0-9]{32})$~D',$path,$m)){
        $links=records('tbl9XH4MW3ZlEnoLU','{Impronta}="'.hash('sha256',$m[1]).'"',['Commessa ID','Staff ID','Scadenza Unix','Ambito']);
        $l=reset($links);
        if(count($links)!==1||!validId($l['Commessa ID']??null)||!validId($l['Staff ID']??null)||
           !in_array($l['Ambito']??'',['manager','technician'],true)||!is_numeric($l['Scadenza Unix']??null)||$l['Scadenza Unix']<=time()) page(404,'Link scaduto o non disponibile');
        go(ROOT.'/event/'.$l['Commessa ID']);
    }
    if(!preg_match($pattern,$path,$m)&&$path!=='/') page(404,'Pagina non disponibile');
    if(($_SESSION['until']??0)<=time()||($_SESSION['tid']??null)!==TENANT){
        forget();
        page(401,'Accedi a Operations','<p>Usa l’indirizzo registrato in Milano Show Rent.</p><a href="'.ROOT.'/auth/login?next='.rawurlencode($path).'"><span class="ms-mark" aria-hidden="true"><i></i><i></i><i></i><i></i></span>Accedi con Microsoft</a>');
    }
    $person=person($_SESSION['oid']);
    if(!$person||$person['id']!==$_SESSION['staff']){forget(); go(ROOT.'/auth/inactive');}
    session_write_close();
    require __DIR__.'/private/projects.php';
    projectView($person,$m[1]??null,$m[2]??null);
} catch(Throwable $e){
    error_log('MSR Operations '.get_class($e).' '.basename($e->getFile()).' '.$e->getLine());
    if(($path??'')==='/hooks/invita'){http_response_code(503); header('Content-Type: application/json'); exit('{"status":"service_unavailable"}');}
    $retry=isset($pattern,$path)&&preg_match($pattern,$path)?$path:'/';
    header('Retry-After: 30');
    page(503,'Operations temporaneamente non disponibile','<p>Attendi 30 secondi e riprova. Se il problema continua, contatta il responsabile.</p><a href="'.ROOT.$retry.'">Riprova</a>');
}
