controladdin "{{ADDIN_NAME}}"
{
    Scripts = '{{BASE}}/Scripts/core.js', '{{BASE}}/Scripts/ui.js';
    StartupScript = '{{BASE}}/Scripts/startup.js';
    StyleSheets = '{{BASE}}/Styles/workspace.css';
    RequestedHeight = 800;
    MinimumHeight = 480;
    HorizontalStretch = true;
    VerticalStretch = true;

    event ControlReady();
    event RequestData(RequestId: Integer; ContextJson: Text);
    event OpenRecord(RecordId: Text; ContextJson: Text);

    procedure SetData(RequestId: Integer; PayloadJson: Text);
    procedure SetError(RequestId: Integer; Message: Text);
}
