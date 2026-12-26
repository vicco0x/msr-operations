<?php
function h($value){
    return htmlspecialchars(is_scalar($value)?(string)$value:'',ENT_QUOTES|ENT_SUBSTITUTE,'UTF-8');
}

function whenText($value){
    if(!is_string($value)) return '';
    if(!preg_match('/^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}:\d{2})(?::\d{2}(?:\.\d+)?)?(Z|[+-]\d{2}:\d{2})?)?$/D',$value,$m)) return $value;
    $date="$m[3]/$m[2]/$m[1]";
    $zone=$m[5]??'';
    return isset($m[4])?$date.' · '.$m[4].($zone==='Z'?' UTC':($zone?' '.$zone:'')):$date;
}

function statusLabel($value){
    return match($value){
        'Quote'=>'Preventivo','Confirmed'=>'Confermato','In Preparation'=>'In preparazione',
        'On Site'=>'In corso','Completed'=>'Completato','Cancelled'=>'Annullato',
        'To Do'=>'Da fare','In Progress'=>'In corso','Done'=>'Completata',
        default=>is_string($value)?$value:''
    };
}

function actionLink($title,$value){
    if(!is_string($value)||!filter_var($value,FILTER_VALIDATE_URL)) return '';
    $url=parse_url($value);
    if(($url['scheme']??'')!=='https'||isset($url['user'])||isset($url['pass'])||
        ($url['port']??443)!==443||str_contains($value,chr(92))) return '';
    return '<a class="action" rel="noreferrer" href="'.h($value).'">'.h($title).' ↗</a>';
}

function placeName($f){
    $parts=[$f['Venue Name']??'', $f['Città']??''];
    return implode(' · ',array_filter($parts,fn($v)=>is_string($v)&&trim($v)!==''));
}

function eventMeta($f){
    $state=statusLabel($f['Status']??'');
    $active=in_array($state,['Confermato','In corso','In preparazione'],true);
    $meta=$state?'<span class="status"'.($active?' data-active':'').'>'.h($state).'</span>':'';
    if($place=placeName($f)) $meta.='<span class="place">'.h($place).'</span>';
    $meta.=actionLink('Apri la mappa',$f['Venue Map URL']??null);
    return $meta?'<div class="hero-meta">'.$meta.'</div>':'';
}

function detailsList($items){
    $html='';
    foreach($items as $label=>$value){
        if(!is_scalar($value)||trim((string)$value)==='') continue;
        $text=h($value);
        if(preg_match('/^(\d{2}\/\d{2}\/\d{4}) · (\d{2}:\d{2}(?: (?:UTC|[+-]\d{2}:\d{2}))?)$/D',$text,$parts)){
            $text=$parts[1].' <span class="clock">'.$parts[2].'</span>';
        }
        if($label==='Colore flycase'){
            $color=strtolower(trim($value));
            $attr=in_array($color,['rosso','verde','blu','giallo'],true)?' data-color="'.$color.'"':'';
            $text='<span class="flycase"'.$attr.'>'.$text.'</span>';
        }
        $html.='<div class="detail"><dt>'.h($label).'</dt><dd>'.$text.'</dd></div>';
    }
    return $html?'<dl>'.$html.'</dl>':'';
}

function projectList($view){
    if(!$view['projects']) return '<section class="empty"><h2>Nessuna commessa assegnata</h2><p>Le commesse compariranno qui quando sarai assegnato alla squadra.</p></section>';
    $roles=[]; $groups=[]; $html='';
    foreach($view['shifts'] as $s){
        $role=trim($s['ruolo']??'');
        if($role!=='') $roles[$s['commessa']][]=$role;
    }
    $today=(new DateTimeImmutable('now',new DateTimeZone('Europe/Rome')))->format('Y-m-d');
    foreach($view['projects'] as $project){
        $f=$project['fields']; $id=$project['id'];
        $start=$f['Start Date']??''; $end=$f['End Date']??'';
        $date=$start?:$end;
        $group=!$date?2:((($end?:$start)<$today)?1:0);
        $range=whenText($date).($start&&$end&&$start!==$end?' – '.whenText($end):'');
        $job=$roles[$id]??[];
        if($project['manager']) array_unshift($job,'Responsabile');
        $info=detailsList(['Data'=>$range,'Luogo'=>placeName($f),'Ruolo'=>implode(' · ',array_unique($job))]);
        $groups[$group][]=[$date,$f['Project Name']??'Commessa',$id,$info];
    }
    foreach(['In corso e in programma','Concluse','Senza data'] as $i=>$heading){
        if(empty($groups[$i])) continue;
        usort($groups[$i],fn($a,$b)=>(($a[0]<=>$b[0])*($i===1?-1:1))?:strnatcasecmp($a[1],$b[1]));
        $html.='<section class="project-group"><h2>'.$heading.'</h2><ul class="project-list">';
        foreach($groups[$i] as [, $title,$id,$info]){
            $html.='<li><a class="project-link" href="'.ROOT.'/operations/event/'.h($id).'"><div><span class="project-title">'.h($title).'</span>'.$info.'</div><span class="project-arrow" aria-hidden="true">→</span></a></li>';
        }
        $html.='</ul></section>';
    }
    return $html;
}

function panel($id,$title,$body){
    return $body?'<section class="card" id="'.$id.'"><h2>'.$title.'</h2>'.$body.'</section>':'';
}

function eventBody($view){
    $f=$view['event']['fields'];
    $times=[]; $shifts=''; $tasks=''; $files=''; $now=time();
    foreach($view['shifts'] as $s){
        if(!$times&&strtotime($s['fine'])>$now){
            $ongoing=strtotime($s['inizio'])<=$now;
            $times[$ongoing?'Fine turno in corso':'Prossimo turno']=whenText($ongoing?$s['fine']:$s['inizio']);
        }
        $shifts.='<article class="block"><h3>'.h(whenText($s['giorno'])).'</h3>'.detailsList([
            'Inizio'=>whenText($s['inizio']),'Fine'=>whenText($s['fine']),'Luogo'=>$s['luogo']??'',
            'Ruolo'=>$s['ruolo']??'','Incarico'=>$s['incarico']??'','Mezzo'=>$s['mezzo']??'','Alloggio'=>$s['alloggio']??''
        ]).actionLink('Mappa alloggio',$s['mappa_alloggio']??null).'</article>';
    }
    foreach(['Dal'=>'Start Date','Al'=>'End Date','Inizio montaggio'=>'Montaggio','Fine montaggio'=>'Fine Montaggio',
        'Inizio smontaggio'=>'Smontaggio','Fine smontaggio'=>'Fine Smontaggio'] as $label=>$key) $times[$label]=whenText($f[$key]??'');
    foreach($view['tasks'] as $task){
        $tasks.='<article class="block"><h3>'.h($task['Task']??'Attività').'</h3>'.detailsList([
            'Stato'=>statusLabel($task['Status']??''),'Priorità'=>$task['Priority']??'',
            'Dal'=>whenText($task['Start Date']??''),'Entro'=>whenText($task['Due Date']??''),'Ora MSR'=>$task['Ora MSR']??''
        ]).'</article>';
    }
    foreach($f['File squadra'] as $file){
        $path=ROOT.'/operations/event/'.h($view['event']['id']).'/file/'.h($file['id']);
        $files.='<li><a href="'.$path.'"><span>'.h($file['filename']).'</span><small>Scarica ↓</small></a></li>';
    }
    $summary=detailsList(['Committente'=>$view['clients'],'Responsabile'=>$view['managers'],'Tipo'=>$f['TAG']??'',
        'Colore flycase'=>trim($f['Colore']??'')?:'Non assegnato']).actionLink('Sito della location',$f['Venue']??null);
    $schedule=panel('orari','Date e orari',detailsList($times));
    $left=panel('turni','I miei turni pubblicati',$shifts).panel('attivita','Le mie attività',$tasks);
    $right=panel('evento','Riepilogo',$summary).panel('file','File squadra',$files?'<ul class="files">'.$files.'</ul>':'');
    if(!empty($f['Description'])) $right.=panel('descrizione','Descrizione','<p>'.nl2br(h($f['Description'])).'</p>');
    $links=[];
    foreach(['orari'=>[$schedule,'Orari'],'turni'=>[$shifts,'Turni'],'attivita'=>[$tasks,'Attività'],'file'=>[$files,'File squadra']] as $id=>[$body,$label]){
        if($body) $links[]='<a href="#'.$id.'">'.$label.'</a>';
    }
    $nav=count($links)>1?'<nav class="section-nav" aria-label="Sezioni della commessa">'.implode('',$links).'</nav>':'';
    return $nav.($schedule?'<div class="event-schedule">'.$schedule.'</div>':'').
        '<div class="flow">'.($left?'<div>'.$left.'</div>':'').'<div>'.$right.'</div></div>';
}
