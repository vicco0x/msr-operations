<?php
require 'operations/private/core.php';
require 'operations/private/view.php';
require 'operations/private/projects.php';

function checkValue($result){
    if(!$result) throw new RuntimeException('Unexpected result');
}
checkValue(PHP_VERSION_ID>=80500 && PHP_VERSION_ID<80600);
checkValue(ROOT==='/operations');
checkValue(whenText('2026-12-31T23:00:00Z')==='31/12/2026 · 23:00 UTC');
checkValue(whenText('2026-12-31T23:00:00+01:00')==='31/12/2026 · 23:00 +01:00');
checkValue(one(['rec00000000000001','rec00000000000002'])===null);
checkValue(h('<test>')==='&lt;test&gt;');
checkValue(actionLink('Mappa','http://example.invalid')==='');
checkValue(str_contains(actionLink('Mappa','https://example.invalid'),'noreferrer'));
checkValue(eventMeta([])==='');
checkValue(str_contains(eventMeta(['Status'=>'Confirmed']),'data-active'));
checkValue(str_contains(projectList(['projects'=>[]]),'Nessuna commessa'));
checkValue((require 'operations/private/config.sample.php')['invites_enabled']===false);
echo "PHP unit checks OK\n";
