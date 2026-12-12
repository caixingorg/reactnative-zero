import {Component,type PropsWithChildren} from 'react';
import {Button} from 'react-native';
export class Boundary extends Component<PropsWithChildren>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true}}
 render(){return this.state.failed?<Button title="重试" onPress={()=>this.setState({failed:false})}/>:this.props.children}
}
