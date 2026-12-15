controladdin "{{ADDIN_NAME}}"
{
    StartupScript = '{{BASE}}/Scripts/startup.js';
    StyleSheets = '{{BASE}}/Styles/workspace.css';
    RequestedHeight = 120;
    HorizontalStretch = true;

    event ControlReady();

    procedure SetText(Value: Text);
}
